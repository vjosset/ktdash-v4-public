//@ts-nocheck
import { genId } from '@/lib/utils/utils'
import { RosterRepository } from '@/src/repositories/roster.repository'
import { Equipment, Option, Roster, RosterIdentity, Weapon } from '@/types'
import fs from 'fs/promises'
import path from 'path'
import { OpService } from './op.service'
import { UserService } from './user.service'

export class RosterService {
  private static repository = new RosterRepository()

  static async getRosterRow(rosterId: string): Promise<Roster | null> {
    const row = await this.repository.getRosterRow(rosterId)
    return row ? new Roster(row) : null
  }

  static async getRosterIdentityRow(rosterId: string): Promise<RosterIdentity | null> {
    return await this.repository.getRosterIdentityRow(rosterId)
  }

  static async getRoster(rosterId: string): Promise<Roster | null> {
    const row = await this.repository.getRoster(rosterId)
    if (!row) return null
    const roster = row ? new Roster(row) : null

    // Hard-coded list of OpTypeIDs that aren't affected by Equipment
    //  E.g. Grots and Squigs for Kommandos, Bomb Squig for Wrecka Krew
    const opTypesNoEq = [
      'ORK-KOM-GROT',
      'ORK-KOM-SQUIG',
      'ORK-WK-SQUIG'
    ]
    const isNemesisOp = (op) => op.opTypeId.startsWith('SPEC-NEM-')

    // Get the selected equipments for this roster
    roster.equipments = []
    roster?.killteam?.equipments.map((eq, idx) => {
      // Check if this equipment ID is in the current roster's eqIds
      if (roster.eqIds?.includes(eq.eqId)) {
        // This equipment is selected, push a deep-copy clone into the roster's equipments
        roster.equipments.push(new Equipment(structuredClone(eq)))

        const effectTokens = (eq.effects ?? '')
          .split('^')
          .map((token) => token.trim())
          .filter((token) => token.length > 0)

        // Extract optype filter (if any) and remove it from effects
        // Sample effects string with optype filter:
        //    optype:CHAOS-WC-GNR,CHAOS-WC-IB,CHAOS-WC-WAR^weptype:M|A:+1
        //    Daemonmaw weapons equipment for WarpCoven only applies to Rubric Marine operatives and give +1 ATK on their Melee weapons
        const optypeToken = effectTokens.find((token) => token.startsWith('optype:'))
        const optypeIds = (optypeToken ?? '')
          .split(':')[1]
          ?.split(',')
          .map((id) => id.trim())
          .filter((id) => id.length > 0) ?? []

        const filteredEffectTokens = effectTokens.filter((token) => !token.startsWith('optype:'))

        const weaponEffects = filteredEffectTokens.filter((token) => token.startsWith('ADDWEP'))
        const nonWeaponEffects = filteredEffectTokens.filter((token) => !token.startsWith('ADDWEP'))

        // If this equipment has a non-weapon effect, add it to the operative's options
        // UNLESS it's a "No equipment" operative type
        if (nonWeaponEffects.length > 0) {
          const option = new Option ({
            optionId: eq.eqId,
            optionName: 'Eq: ' + eq.eqName,
            description: eq.description,
            effects: nonWeaponEffects.join('^')
          })
          roster?.ops?.map((op) => !opTypesNoEq.includes(op.opTypeId) && !isNemesisOp(op) && (op.options = op.options ?? []))
          roster?.ops?.map((op) => {
            if (opTypesNoEq.includes(op.opTypeId) || isNemesisOp(op)) return
            if (optypeIds.length > 0 && !optypeIds.includes(op.opTypeId)) return
            op.options?.push(option)
          })
        }

        // If this equipment grants weapons, add each one to all applicable operatives in this roster
        weaponEffects.forEach((weaponEffect, weaponIdx) => {
          // Example: ADDWEP:Combat Blade|M|5|3+|3/4|Rending
          const [, weaponData = ''] = weaponEffect.split(':', 2)
          if (!weaponData) return
          const wepstats = weaponData.split('|')
          const wepIdSuffix = weaponIdx === 0 ? '-EQ' : `-EQ-${weaponIdx}`
          const weaponProfileId = `${eq.eqId}${wepIdSuffix}-0`
          const wep: Weapon = new Weapon( {
            wepId: eq.eqId + wepIdSuffix, // Append "-EQ" so that options and equipments that modify specific weapon IDs don't have collisions (e.g. BG - Boltgun vs Blight Grenade)
            wepName: 'Eq: ' + (wepstats[0] ?? ''),
            wepType: wepstats[1],
            seq: 1000, // Always last
            profiles: [
              {
                profileId: weaponProfileId,
                ATK: wepstats[2],
                HIT: wepstats[3],
                DMG: wepstats[4],
                WR: wepstats[5]
              }
            ]
          })

          roster?.ops?.map((op) => {
            if (opTypesNoEq.includes(op.opTypeId) || isNemesisOp(op)) return
            if (optypeIds.length > 0 && !optypeIds.includes(op.opTypeId)) return
            op.weapons = op.weapons ?? []
            // Deep-copy the weapon for each operative
            op.weapons.push(new Weapon(structuredClone(wep)))
          })
        })
      }
    })

    // Fill the ops with their OpType's stats
    roster?.ops.map((op) => OpService.buildOpStats(op))

    return roster
  }

  static async getRandomSpotlight(): Promise<Roster | null> {
    const rosterId = await this.repository.getRandomSpotlightRosterId()
    if (!rosterId) return null
    return await this.getRoster(rosterId)
  }

  static async createRoster(data: Partial<Roster>): Promise<Roster | null> {
    const rosterId = await this.createRosterRow(data)
    return await this.getRoster(rosterId)
  }

  // Create without loading the roster back. Returns the new roster's ID.
  private static async createRosterRow(data: Partial<Roster>): Promise<string> {
    data.rosterId = genId()

    // Always make the new roster the first one in the user's list
    data.seq = -1
    const raw = await this.repository.createRoster(data)
    if (!raw) throw new Error('Failed to create roster')

    // Reorder/re-seq the user's rosters
    await UserService.fixRosterSeqs(data.userId)

    return data.rosterId
  }

  static async updateRoster(rosterId: string, data: Partial<Roster>): Promise<Roster | null> {
    // Reset op activation if this is the next Turn
    if (data.turn) {
      const originalRoster = await this.getRosterRow(rosterId)
      if (data.turn > originalRoster.turn) {
        await this.repository.resetRosterActivation(rosterId)
      }
    }

    // Apply updates
    const raw = await this.repository.updateRoster(rosterId, data)
    if (!raw) throw new Error('Failed to update roster')

    // Get the new roster
    return await this.getRoster(rosterId)
  }

  static async deleteRoster(rosterId: string): Promise<void> {
    const roster = await this.getRosterRow(rosterId)

    // Delete all images/portraits for this roster
    const uploadDir = path.join(process.cwd(), 'public', 'uploads')
    const dirName = path.join(uploadDir, `user_${roster.userId}`, `roster_${rosterId}`)
    try {
      await fs.rm(dirName, { recursive: true, force: true })
    }
    catch {
      // Something went wrong - Just log it and move on
      console.error('Could not delete portraits for roster', rosterId)
    }

    await this.repository.deleteRoster(rosterId)
    await UserService.fixRosterSeqs(roster.userId)
  }

  /*
    Set the display order of a user's rosters. Only writes the ones that move.
    Returns an error status if any roster is missing or belongs to someone else.
  */
  static async reorderRosters(userId: string, updates: Array<{ rosterId: string, seq: number }>): Promise<404 | 403 | null> {
    const rows = await this.repository.getRosterSeqRows(updates.map((update) => update.rosterId))
    const rowsById = new Map(rows.map((row) => [row.rosterId, row]))

    if (updates.some(({ rosterId }) => !rowsById.has(rosterId))) return 404
    if (rows.some((row) => row.userId !== userId)) return 403

    const changed = updates.filter(({ rosterId, seq }) => rowsById.get(rosterId).seq !== seq)
    if (changed.length > 0) await this.repository.updateRosterSeqs(changed)
    return null
  }

  static async resetRoster(rosterId: string): Promise<Roster | null> {
    const roster = await this.getRoster(rosterId)
    if (!roster) throw new Error('Roster not found')

    // Reset roster trackers
    await this.repository.updateRoster(rosterId, {
      turn: 1,
      VP: 0,
      CP: 3,
      ployIds: ''
    })

    // Reset all ops' activation and currWOUNDS
    // Op's wounds should already be updated if needed in getRoster which calls buildOpStats to apply mods
    await OpService.updateOpRows(
      roster.ops
        .filter((op) => op.isActivated || op.currWOUNDS !== op.WOUNDS)
        .map((op) => ({ opId: op.opId, data: { currWOUNDS: op.WOUNDS, isActivated: false } }))
    )

    // Return the updated roster
    return await this.getRoster(rosterId)
  }

  static async cloneRoster(sourceRosterId: string, destUserId: string, destRosterName: string): Promise<Roster | null> {
    // Get the full roster to clone
    const sourceRoster = await RosterService.getRoster(sourceRosterId)
    if (!sourceRoster) return null

    const newRosterRow = {
      userId: destUserId,
      killteamId: sourceRoster.killteamId,
      seq: -1,
      rosterName: destRosterName,
      turn: 1,
      VP: 0,
      CP: 3,
      eqIds: '',
      ployIds: '',
      viewCount: 0,
      importCount: 0,
      isSpotlight: false,
      hasCustomPortrait: false,
    }

    if (sourceRoster.userId != destUserId) {
      // Imported from another user - Increment import count
      this.incrementRosterImportCount(sourceRosterId)
    }

    // Now create the roster and its ops
    const newRosterId = await this.createRosterRow(newRosterRow)

    await OpService.createOps(sourceRoster.ops.map((op) => ({
      rosterId: newRosterId,
      opName: op.opName,
      opTypeId: op.opTypeId,
      seq: op.seq,
      wepIds: op.wepIds,
      optionIds: op.optionIds,
      currWOUNDS: op.WOUNDS,
      description: op.description
    })))

    // Get the finalized roster with all its stuff
    return await RosterService.getRoster(newRosterId)
  }

  static async deleteRosterPortrait(rosterId: string): Promise<Roster | null> {
    const roster = await this.getRosterRow(rosterId)
    if (!roster) throw new Error('Roster not found')

    // Update DB first (don't wait for file system to succeed)
    const updatedRoster = await this.updateRoster(rosterId, { hasCustomPortrait: false, portraitUpdatedAt: new Date() })

    try {
      const uploadDir = process.env.UPLOADS_DIR!
      const filePath = path.resolve(
        uploadDir,
        `user_${roster.userId}`,
        `roster_${roster.rosterId}`,
        `roster_${roster.rosterId}.jpg`
      )

      await fs.unlink(filePath)
    } catch (ex) {
      // Log but don't block flow
      console.warn(`Could not delete portrait file for roster ${rosterId}:`, ex)
    }

    return updatedRoster
  }

  static async incrementRosterViewCount(rosterId) {
    await this.repository.incrementRosterViewCount(rosterId)
  }

  static async incrementRosterImportCount(rosterId) {
    await this.repository.incrementRosterImportCount(rosterId)
  }
}
