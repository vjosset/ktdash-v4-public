import { FactionService } from '@/services/faction.service'
import { NextResponse } from 'next/server'

export async function GET(req: Request, { params }: { params: Promise<{ factionId: string }> }) {
  const { factionId } = await params
  const faction = await FactionService.getFaction(factionId)
  if (!faction) {
    return NextResponse.json({ error: 'Killteam not found' }, { status: 404 })
  }

  return NextResponse.json(faction)
}
