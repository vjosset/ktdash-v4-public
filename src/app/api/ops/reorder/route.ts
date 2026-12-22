import { OpService, RosterService } from '@/services'
import { getAuthSession } from '@/src/lib/auth'
import { NextResponse } from 'next/server'

export async function POST(req: Request) {
  const session = await getAuthSession()
  if (!session?.user?.userId) {
    return new NextResponse('Unauthorized', { status: 401 })
  }

  let body: any
  let updates: Array<{ opId: string; seq: number }>
  let normalize = false
  try {
    body = await req.json()
  } catch {
    return new NextResponse('Invalid JSON', { status: 400 })
  }

  // Support both legacy array body and new object body { updates, normalize? }
  if (Array.isArray(body)) {
    updates = body
    normalize = false
  } else {
    updates = body?.updates
    normalize = Boolean(body?.normalize)
  }

  if (!Array.isArray(updates) || !updates.every(op => op.opId && typeof op.seq === 'number')) {
    return new NextResponse('Invalid request body', { status: 400 })
  }

  try {
    if (updates.length === 0) return new NextResponse('OK', { status: 200 })

    // All updates must be for the same roster, and it must belong to this user
    const rosterId = (await OpService.getOpRow(updates[0].opId))?.rosterId
    const rosterRow = rosterId ? await RosterService.getRosterRow(rosterId) : null
    if (!rosterId || !rosterRow) return new NextResponse('Op not found', { status: 404 })
    if (rosterRow.userId !== session.user.userId) return new NextResponse('Forbidden', { status: 403 })

    const reordered = await OpService.reorderOps(rosterId, updates, normalize)
    if (!reordered) return new NextResponse('All updates must target the same roster', { status: 400 })

    // Return the updated roster so the client can refresh state consistently
    const updatedRoster = await RosterService.getRoster(rosterId)
    return NextResponse.json(updatedRoster?.toPlain(), { status: 200 })
  } catch (err) {
    console.error('Failed to update roster order', err)
    return new NextResponse('Internal Server Error', { status: 500 })
  }
}
