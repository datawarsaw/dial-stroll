/** The difference between two snapshots. Places are matched by id, then by brand and position. */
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
  /** Share of the earlier places found again. */
  matched: number
  /** Places whose id changed and that were recognised by brand and position. */
  byPosition: number
  /** Brands that lost most of their places. More often a broken file than a closed chain. */
  doubtful: string[]
}

/** Pairs up what is left of each brand, nearest first, within the distance that counts as re-measurement. */
function matchByPosition(before: readonly Place[], after: readonly Place[]): Set<Place> {
  const cell = 0.01
  const grid = new Map<string, Place[]>()
  const key = (brand: string, x: number, y: number) => `${x}|${y}|${fold(brand)}`
  const exact = (p: Place) => p.precision !== 'city'
  for (const place of before.filter(exact)) {
    const at = key(place.brand, Math.floor(place.at[0] / cell), Math.floor(place.at[1] / cell))
    grid.set(at, [...(grid.get(at) ?? []), place])
  }
  const pairs: Array<{ a: Place; b: Place; km: number }> = []
  for (const b of after.filter(exact)) {
    // A degree of longitude shrinks towards the poles, so look further sideways there.
    const reach = Math.min(20, Math.ceil(0.2 / Math.max(0.02, Math.cos((b.at[1] * Math.PI) / 180))))
    const [x, y] = [Math.floor(b.at[0] / cell), Math.floor(b.at[1] / cell)]
    for (let dx = -reach; dx <= reach; dx += 1) for (let dy = -1; dy <= 1; dy += 1) {
      for (const a of grid.get(key(b.brand, x + dx, y + dy)) ?? []) {
        const km = distanceKm(a.at, b.at)
        if (km <= MOVE_THRESHOLD_KM) pairs.push({ a, b, km })
      }
    }
  }
  const matched = new Set<Place>()
  for (const { a, b } of pairs.sort((p, q) => p.km - q.km)) {
    if (matched.has(a) || matched.has(b)) continue
    matched.add(a)
    matched.add(b)
  }
  return matched
}

export function compareSnapshots(before: readonly Place[], after: readonly Place[]): ChangeReport {
  const old = new Map(before.map((p) => [p.id, p]))
  const current = new Set(after.map((p) => p.id))
  const samePlace = matchByPosition(before.filter((p) => !current.has(p.id)), after.filter((p) => !old.has(p.id)))
  const changes: Change[] = []
  for (const place of after) {
    const previous = old.get(place.id)
    if (!previous && samePlace.has(place)) continue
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
  for (const place of before) if (!current.has(place.id) && !samePlace.has(place)) changes.push({ kind: 'closed', place })

  const brands = new Map<string, ChangeReport['brands'][number]>()
  for (const { kind, place } of changes) {
    const row = brands.get(place.brand) ?? { brand: place.brand, opened: 0, closed: 0, moved: 0, net: 0 }
    row[kind] += 1
    row.net = row.opened - row.closed
    brands.set(place.brand, row)
  }
  const sizes = new Map<string, number>()
  for (const { brand } of before) sizes.set(brand, (sizes.get(brand) ?? 0) + 1)
  return {
    changes,
    byPosition: samePlace.size / 2,
    doubtful: [...brands.values()].filter((b) => b.closed >= 5 && b.closed > (sizes.get(b.brand) ?? 0) / 2).map((b) => b.brand),
    brands: [...brands.values()].sort((a, b) => b.net - a.net || a.brand.localeCompare(b.brand)),
    matched: before.length === 0 ? 1 : before.filter((p) => current.has(p.id) || samePlace.has(p)).length / before.length,
  }
}
