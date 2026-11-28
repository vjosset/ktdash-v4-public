/**
 * One-time cleanup: remove WebEvent rows recorded from bot user-agents.
 *
 * Uses the same `isbot` matcher as /api/events, so what gets purged here is
 * exactly what the route now refuses to record.
 *
 * Walks the table in primary-key order in small chunks and deletes by eventId,
 * so every statement touches only a narrow PK range and holds locks for
 * milliseconds — safe to run against a live site (off-peak still recommended).
 *
 *   npm run purgebots                          # dry run over all time
 *   npm run purgebots -- --delete              # actually delete
 *   npm run purgebots -- --since 2026-06-01 --until 2026-09-01
 *   npm run purgebots -- --delete --from 1234567   # resume after an interruption
 *
 * Options:
 *   --delete           Delete matching rows (default: dry run, count only)
 *   --since YYYY-MM-DD Only events on/after this date
 *   --until YYYY-MM-DD Only events before this date
 *   --from <eventId>   Start after this eventId (resume point printed during runs)
 *   --chunk <n>        Rows read per chunk (default 5000)
 *   --pause <ms>       Pause between chunks (default 100)
 */
import { PrismaClient } from '@prisma/client'
import { isbot } from 'isbot'

const prisma = new PrismaClient()

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`)
  return i >= 0 ? process.argv[i + 1] : undefined
}

function parseDate(name: string): Date | undefined {
  const v = arg(name)
  if (!v) return undefined
  const d = new Date(v)
  if (isNaN(d.getTime())) throw new Error(`Invalid --${name} date: ${v}`)
  return d
}

const doDelete = process.argv.includes('--delete')
const since = parseDate('since')
const until = parseDate('until')
const fromId = Number(arg('from') ?? 0)
const CHUNK = Number(arg('chunk') ?? 5000)
const PAUSE_MS = Number(arg('pause') ?? 100)
const LOG_EVERY = 100 // chunks

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

// Finish the current chunk on Ctrl-C, then print where to resume
let stopRequested = false
process.on('SIGINT', () => {
  if (stopRequested) process.exit(1)
  stopRequested = true
  console.log('\nStopping after current chunk… (Ctrl-C again to force)')
})

async function main() {
  // Translate the date window into an eventId window once, via IX_datestamp.
  // eventId is autoincrement and datestamp defaults to now(), so they rise together.
  let cursor = fromId
  let endId: number | undefined

  if (since) {
    const first = await prisma.webEvent.findFirst({
      where: { datestamp: { gte: since } },
      orderBy: { datestamp: 'asc' },
      select: { eventId: true },
    })
    if (!first) return console.log('No events on/after --since date.')
    cursor = Math.max(cursor, first.eventId - 1)
  }

  if (until) {
    const last = await prisma.webEvent.findFirst({
      where: { datestamp: { lt: until } },
      orderBy: { datestamp: 'desc' },
      select: { eventId: true },
    })
    if (!last) return console.log('No events before --until date.')
    endId = last.eventId
  }

  console.log(
    `${doDelete ? 'DELETING' : 'Dry run'}: eventId > ${cursor}${endId !== undefined ? ` and <= ${endId}` : ''}` +
      ` | chunk ${CHUNK}, pause ${PAUSE_MS}ms`
  )

  // userAgent -> { bot, count }; isbot runs once per distinct UA
  const uaStats = new Map<string, { bot: boolean; count: number }>()
  let scanned = 0
  let matched = 0
  let deleted = 0
  let chunks = 0
  const started = Date.now()

  while (!stopRequested) {
    const rows = await prisma.webEvent.findMany({
      where: { eventId: endId !== undefined ? { gt: cursor, lte: endId } : { gt: cursor } },
      orderBy: { eventId: 'asc' },
      take: CHUNK,
      select: { eventId: true, userAgent: true },
    })
    if (rows.length === 0) break

    const botIds: number[] = []
    for (const r of rows) {
      let s = uaStats.get(r.userAgent)
      if (!s) {
        s = { bot: isbot(r.userAgent), count: 0 }
        uaStats.set(r.userAgent, s)
      }
      if (s.bot) {
        s.count++
        botIds.push(r.eventId)
      }
    }

    if (doDelete && botIds.length > 0) {
      const res = await prisma.webEvent.deleteMany({ where: { eventId: { in: botIds } } })
      deleted += res.count
    }

    scanned += rows.length
    matched += botIds.length
    cursor = rows[rows.length - 1].eventId
    chunks++

    if (chunks % LOG_EVERY === 0) {
      const secs = ((Date.now() - started) / 1000).toFixed(0)
      console.log(`  scanned ${scanned}, bots ${matched}${doDelete ? `, deleted ${deleted}` : ''} | cursor ${cursor} | ${secs}s`)
    }

    if (PAUSE_MS > 0) await sleep(PAUSE_MS)
  }

  const secs = ((Date.now() - started) / 1000).toFixed(0)
  console.log(`\nScanned ${scanned} rows in ${secs}s`)
  console.log(`Bot rows: ${matched} (${scanned ? ((matched / scanned) * 100).toFixed(1) : 0}%)`)
  if (doDelete) console.log(`Deleted:  ${deleted}`)

  const topBots = [...uaStats.entries()]
    .filter(([, s]) => s.bot)
    .sort((a, b) => b[1].count - a[1].count)
  console.log(`\nTop bot user-agents (${topBots.length} distinct):`)
  for (const [ua, s] of topBots.slice(0, 25)) {
    console.log(`  ${String(s.count).padStart(8)}  ${ua.substring(0, 140)}`)
  }

  if (stopRequested) {
    console.log(`\nInterrupted. Resume by re-running the same command with: --from ${cursor}`)
  } else if (!doDelete) {
    console.log('\nDry run — nothing deleted. Re-run with --delete to purge.')
  }
}

main()
  .catch((err) => {
    console.error(err)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
