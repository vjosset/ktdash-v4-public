import { prisma, type AppPrismaClient } from '@/lib/prisma'

export abstract class BaseRepository {
  protected prisma: AppPrismaClient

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
      orderBy: [{ seq: 'asc' }]
    })

    await Promise.all(
      rosters.map((roster, index) =>
        this.prisma.roster.update({
          where: { rosterId: roster.rosterId },
          data: { seq: index + 1 }
        })
      )
    )
  }
}
