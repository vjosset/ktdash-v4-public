import type { Op } from '@prisma/client'
import { BaseRepository } from './base.repository'

export class OpRepository extends BaseRepository {
  async getOpRow(opId: string): Promise<Op | null> {
    return this.prisma.op.findUnique({
      where: { opId }
    })
  }

  async getOp(opId: string) {
    return this.prisma.op.findUnique({
      where: { opId },
      include: {
        roster: true,
        opType: {
          include: {
            weapons: {
              include: {
                profiles: {
                  orderBy: { seq: 'asc' }
                }
              },
              orderBy:[
                { wepType: 'desc'},
                { seq: 'asc' },
              ]
            },
            options: {
              orderBy:[
                { seq: 'asc' },
              ]
            },
            abilities: true,
          }
        },
      }
    })
  }

  async getOpSeqRows(rosterId: string) {
    return this.prisma.op.findMany({
      where: { rosterId },
      select: { opId: true, seq: true },
      orderBy: { seq: 'asc' }
    })
  }

  async createOp(data: Partial<Op>) {
    return this.prisma.op.create({ data: this.newOpData(data) })
  }

  async createOps(ops: Partial<Op>[]) {
    return this.prisma.op.createMany({ data: ops.map(op => this.newOpData(op)) })
  }

  private newOpData(data: Partial<Op>) {
    return {
      opId: data.opId ?? '',
      opTypeId: data.opTypeId ?? '',
      currWOUNDS: data.currWOUNDS ?? 0,
      opName: data.opName ?? '',
      seq: data.seq ?? 0,
      isActivated: false,
      opOrder: 'concealed',
      wepIds: data.wepIds ?? '',
      optionIds: data.optionIds ?? '',
      rosterId: data.rosterId ?? '',
      description: data.description ?? ''
    }
  }

  // Apply several op updates in one transaction
  async updateOps(updates: Array<{ opId: string, data: Partial<Op> }>) {
    await this.prisma.$transaction(
      updates.map(({ opId, data }) =>
        this.prisma.op.update({ where: { opId }, data, select: { opId: true } })
      )
    )
  }

  async updateOp(opId: string, data: Partial<Op>) {
    return this.prisma.op.update({
      where: { opId },
      data
    })
  }

  async deleteOp(opId: string) {
    return this.prisma.op.delete({
      where: { opId }
    })
  }
}
