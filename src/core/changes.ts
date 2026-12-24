/** The difference between two snapshots. Places are matched by id, so ids must be stable. */
import { fold } from './cities.ts'
import { distanceKm } from './geo.ts'
import type { Place } from './types.ts'

export type ChangeKind = 'opened' | 'closed' | 'moved'
export interface Change { kind: ChangeKind; place: Place; movedKm?: number }

/** Below this, a difference in position is taken as re-measurement. */
export const MOVE_THRESHOLD_KM = 0.15

export interface ChangeReport {
  changes: Change[]
  brands: Array<{ brand: string; opened: number; closed: number; moved: number; net: number }>
  /** Share of the earlier ids found in the later snapshot. A low share means the ids are not stable. */
  matched: number
}

export function compareSnapshots(before: readonly Place[], after: readonly Place[]): ChangeReport {
  const old = new Map(before.map((p) => [p.id, p]))
  const current = new Set(after.map((p) => p.id))
  const changes: Change[] = []
  for (const place of after) {
    const previous = old.get(place.id)
    if (!previous) { changes.push({ kind: 'opened', place }); continue }
    // The shop stayed and changed hands: one network lost it and another gained it.
    if (fold(previous.brand) !== fold(place.brand)) {
      changes.push({ kind: 'closed', place: previous }, { kind: 'opened', place })
      continue
    }
    // A move between two city-level guesses says nothing about the shop.
    if (previous.precision === 'city' || place.precision === 'city') continue
    const movedKm = distanceKm(previous.at, place.at)
    if (movedKm > MOVE_THRESHOLD_KM) changes.push({ kind: 'moved', place, movedKm })
  }
  for (const place of before) if (!current.has(place.id)) changes.push({ kind: 'closed', place })

  const brands = new Map<string, ChangeReport['brands'][number]>()
  for (const { kind, place } of changes) {
    const row = brands.get(place.brand) ?? { brand: place.brand, opened: 0, closed: 0, moved: 0, net: 0 }
    row[kind] += 1
    row.net = row.opened - row.closed
    brands.set(place.brand, row)
  }
  return {
    changes,
    brands: [...brands.values()].sort((a, b) => b.net - a.net || a.brand.localeCompare(b.brand)),
    matched: before.length === 0 ? 1 : before.filter((p) => current.has(p.id)).length / before.length,
  }
}
