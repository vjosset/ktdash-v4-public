import { prisma } from '@/lib/prisma'
import type { PrismaClient } from '@prisma/client'

// The parts of a user shown alongside their rosters and killteams. These records are sent to
// every visitor, so never include the full user row.
export const PUBLIC_USER = { select: { userId: true, userName: true, isPrivate: true } } as const

export abstract class BaseRepository {
  protected prisma: PrismaClient

  constructor() {
    this.prisma = prisma
  }
  
  async fixRosterSeqs(userId: string) {
    // Reorder/re-seq the user's rosters
    if (!userId) {
      throw 'Missing required input userId'
    }
    const rosters = await this.prisma.roster.findMany({
      where: { userId: userId },
      select: { rosterId: true, seq: true },
      orderBy: [{ seq: 'asc' }]
    })

    await this.updateRosterSeqs(
      rosters
        .map((roster, index) => ({ rosterId: roster.rosterId, seq: index + 1, oldSeq: roster.seq }))
        .filter(({ seq, oldSeq }) => seq !== oldSeq)
    )
  }

  async updateRosterSeqs(updates: Array<{ rosterId: string, seq: number }>) {
    await this.prisma.$transaction(
      updates.map(({ rosterId, seq }) =>
        this.prisma.roster.update({ where: { rosterId }, data: { seq }, select: { rosterId: true } })
      )
    )
  }
}
