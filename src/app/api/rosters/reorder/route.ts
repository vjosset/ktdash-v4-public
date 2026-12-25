import { RosterService } from '@/services'
import { getAuthSession } from '@/src/lib/auth'
import { NextResponse } from 'next/server'

export async function POST(req: Request) {
  const session = await getAuthSession()
  if (!session?.user?.userId) {
    return new NextResponse('Unauthorized', { status: 401 })
  }

  let updates
  try {
    updates = await req.json()
  } catch {
    return new NextResponse('Invalid JSON', { status: 400 })
  }

  if (!Array.isArray(updates) || !updates.every(u => u.rosterId && typeof u.seq === 'number')) {
    return new NextResponse('Invalid request body', { status: 400 })
  }

  try {
    const errorStatus = await RosterService.reorderRosters(session.user.userId, updates)
    if (errorStatus) {
      return new NextResponse(errorStatus === 404 ? 'Roster not found' : 'Forbidden', { status: errorStatus })
    }
    return new NextResponse('OK', { status: 200 })
  } catch (err) {
    console.error('Failed to update roster order', err)
    return new NextResponse('Internal Server Error', { status: 500 })
  }
}
