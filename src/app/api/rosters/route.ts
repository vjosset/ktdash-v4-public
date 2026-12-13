import { getAuthSession } from '@/lib/auth'
import { parseNewRoster } from '@/lib/utils/rosterInput'
import { RosterService } from '@/services/roster.service'
import { NextResponse } from 'next/server'

// Create new roster
export async function POST(req: Request) {
  const session = await getAuthSession()
  if (!session?.user) return new NextResponse('Unauthorized', { status: 401 })

  // Get the request payload
  const { data, error } = parseNewRoster(await req.json().catch(() => null))
  if (error !== undefined) return NextResponse.json({ error }, { status: 400 })

  // Create the roster, always owned by the current user
  const roster = await RosterService.createRoster({ ...data, userId: session.user.userId })

  return NextResponse.json(roster)
}
