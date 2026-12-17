import type { Roster } from '@/types'

const MAX_INT = 2147483647

type RosterUpdates = Partial<Pick<Roster,
  'rosterName' | 'description' | 'turn' | 'VP' | 'CP' | 'eqIds' | 'ployIds' | 'isSpotlight'
>>

type Parsed<T> = { data: T; error?: undefined } | { data?: undefined; error: string }

/*
  Roster request bodies must never reach Prisma as-is: its `data` argument also
  accepts nested relation writes, so a raw body could modify other users' records.
  Only the fields named here get through, and only as plain values.
*/
export function parseRosterUpdates(body: any): Parsed<RosterUpdates> {
  const data: RosterUpdates = {}

  if (body?.rosterName !== undefined) {
    if (typeof body.rosterName !== 'string' || body.rosterName.length > 250) {
      return { error: 'rosterName must be text of at most 250 characters' }
    }
    data.rosterName = body.rosterName
  }

  if (body?.description !== undefined) {
    if (typeof body.description !== 'string') {
      return { error: 'description must be text' }
    }
    data.description = body.description
  }

  for (const [field, min] of [['turn', 1], ['VP', 0], ['CP', 0]] as const) {
    const value = body?.[field]
    if (value === undefined) continue
    if (!Number.isInteger(value) || value < min || value > MAX_INT) {
      return { error: `${field} must be a whole number of at least ${min}` }
    }
    data[field] = value
  }

  for (const field of ['eqIds', 'ployIds'] as const) {
    const value = body?.[field]
    if (value === undefined) continue
    if (typeof value !== 'string' || value.length > 191) { // Prisma's default MySQL VARCHAR length
      return { error: `${field} must be text of at most 191 characters` }
    }
    data[field] = value
  }

  if (body?.isSpotlight !== undefined) {
    if (typeof body.isSpotlight !== 'boolean') return { error: 'isSpotlight must be true or false' }
    data.isSpotlight = body.isSpotlight
  }

  return { data }
}

export function parseNewRoster(body: any): Parsed<{ rosterName: string; killteamId: string }> {
  const { rosterName, killteamId } = body ?? {}

  if (typeof rosterName !== 'string' || !rosterName || rosterName.length > 250) {
    return { error: 'rosterName is required and must be at most 250 characters' }
  }
  if (typeof killteamId !== 'string' || !killteamId || killteamId.length > 20) {
    return { error: 'killteamId is required' }
  }

  return { data: { rosterName, killteamId } }
}
