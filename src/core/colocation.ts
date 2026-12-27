/**
 * Do two brands stand next to each other more often than chance would have it?
 *
 * Positions never move. Only the brand names are dealt out again, many times, and the real street is
 * compared with those deals. What counts as chance is a choice, so there are three versions of it.
 */
import { buildCities } from './cities.ts'
import { distanceKm, isApproximate } from './geo.ts'
import type { Place } from './types.ts'

/**
 * `free`: names are dealt out within each country.
 * `apart`: the same, but with no more pairs of neighbours of one brand than in reality.
 * `city`: as `apart`, dealt out within each city. Places next to each other are in one city, whatever their files call it.
 */
export const CHANCES = ['free', 'apart', 'city'] as const
export type Chance = (typeof CHANCES)[number]

export interface PairResult {
  pair: [string, string]
  /** Shops of either brand with the other one next door. */
  observed: number
  expected: number
  /** The middle 95% of the deals. */
  low: number
  high: number
  /** Two-sided. Never 0: with n deals it cannot be below 2 / (n + 1). */
  p: number
  /** How many deals gave each value, starting at `from`. */
  histogram: { from: number; counts: number[] }
}
export interface Colocation { radiusKm: number; chance: Chance; deals: number; shops: number; besideAny: number; besideOwn: number; pairs: PairResult[] }

/** A small seeded generator, so that a published figure can be computed again. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** For each place, the others within the radius. */
export function neighbours(places: readonly Place[], radiusKm: number): number[][] {
  const cell = Math.max(0.005, radiusKm / 100)
  const grid = new Map<string, number[]>()
  const spot = (p: Place) => [Math.floor(p.at[0] / cell), Math.floor(p.at[1] / cell)]
  places.forEach((p, i) => { const key = spot(p).join(); grid.set(key, [...(grid.get(key) ?? []), i]) })
  return places.map((p, i) => {
    const [x, y] = spot(p)
    // A degree of longitude shrinks towards the poles.
    const reach = Math.ceil(1 / Math.max(0.05, Math.cos((p.at[1] * Math.PI) / 180)))
    const found: number[] = []
    for (let dx = -reach; dx <= reach; dx += 1) for (let dy = -1; dy <= 1; dy += 1) {
      for (const j of grid.get(`${x + dx},${y + dy}`) ?? []) if (j !== i && distanceKm(p.at, places[j].at) <= radiusKm) found.push(j)
    }
    return found
  })
}

/** The places each one may swap with. */
function swapGroups(places: readonly Place[], near: readonly number[][], chance: Chance): number[][] {
  const key = new Map<Place, string>()
  if (chance === 'city') for (const city of buildCities(places)) for (const p of city.places) key.set(p, `${p.country}|${city.key}`)
  else for (const p of places) key.set(p, p.country)
  // Brands call one place Toronto and North York, or Bluewater and Greenhithe. A shared doorstep settles it.
  const parent = new Map<string, string>()
  const top = (k: string): string => { const up = parent.get(k); return up === undefined ? k : top(up) }
  if (chance === 'city') near.forEach((others, i) => {
    for (const j of others) {
      const [a, b] = [top(key.get(places[i])!), top(key.get(places[j])!)]
      if (a !== b && places[i].country === places[j].country) parent.set(a, b)
    }
  })
  const groups = new Map<string, number[]>()
  const own = places.map((p) => top(key.get(p)!))
  own.forEach((k, i) => { const group = groups.get(k); if (group) group.push(i); else groups.set(k, [i]) })
  return own.map((k) => groups.get(k)!)
}

/** Deals out the names again and again. Each call of `next` returns the brand index of every place. */
export function dealer(places: readonly Place[], near: readonly number[][], brands: readonly string[], chance: Chance, random: () => number) {
  const label = Int32Array.from(places, (p) => brands.indexOf(p.brand))
  const group = swapGroups(places, near, chance)
  const own = (i: number) => near[i].reduce((n, j) => n + Number(label[j] === label[i]), 0)
  const limit = places.reduce((n, _, i) => n + own(i), 0) / 2
  let beside = limit
  const swap = () => {
    const i = Math.floor(random() * places.length)
    const j = group[i][Math.floor(random() * group[i].length)]
    if (label[i] === label[j]) return
    const before = own(i) + own(j)
    const turn = () => { const kept = label[i]; label[i] = label[j]; label[j] = kept }
    turn()
    // The two differ in brand before and after, so no pair is counted twice.
    const after = beside + own(i) + own(j) - before
    if (chance !== 'free' && after > limit) turn()
    else beside = after
  }
  const mix = (rounds: number) => { for (let n = rounds * places.length; n > 0; n -= 1) swap() }
  mix(200)
  return { next: () => { mix(10); return label } }
}

export function pairsOf(brands: readonly string[]): Array<[number, number]> {
  return brands.flatMap((_, a) => brands.slice(a + 1).map((_, k): [number, number] => [a, a + 1 + k]))
}

/** Shops of either brand with the other within the radius, for every pair. */
export function countPairs(label: ArrayLike<number>, near: readonly number[][], size: number, pairs: ReadonlyArray<[number, number]>): number[] {
  const beside = new Int32Array(size * size)
  const seen = new Int32Array(size).fill(-1)
  near.forEach((others, i) => {
    for (const j of others) if (seen[label[j]] !== i) { seen[label[j]] = i; beside[label[i] * size + label[j]] += 1 }
  })
  return pairs.map(([a, b]) => beside[a * size + b] + beside[b * size + a])
}

export function colocation(all: readonly Place[], { radiusKm, chance, deals, seed }: { radiusKm: number; chance: Chance; deals: number; seed: number }): Colocation {
  // A point that stands for a whole city has no next door.
  const places = all.filter((p) => !isApproximate(p))
  const brands = [...new Set(places.map((p) => p.brand))].sort((a, b) => a.localeCompare(b))
  const pairs = pairsOf(brands)
  const near = neighbours(places, radiusKm)
  const real = places.map((p) => brands.indexOf(p.brand))
  const observed = countPairs(real, near, brands.length, pairs)
  const samples = pairs.map(() => new Array<number>())
  const { next } = dealer(places, near, brands, chance, seeded(seed))
  for (let n = 0; n < deals; n += 1) countPairs(next(), near, brands.length, pairs).forEach((value, k) => samples[k].push(value))
  return {
    radiusKm, chance, deals, shops: places.length,
    besideAny: near.filter((n) => n.length > 0).length,
    besideOwn: near.filter((n, i) => n.some((j) => real[j] === real[i])).length,
    pairs: pairs.map(([a, b], k) => {
      const sorted = samples[k].toSorted((x, y) => x - y)
      const from = sorted[0]
      const counts = new Array<number>(sorted[sorted.length - 1] - from + 1).fill(0)
      for (const value of sorted) counts[value - from] += 1
      const tail = Math.min(sorted.filter((v) => v >= observed[k]).length, sorted.filter((v) => v <= observed[k]).length)
      return {
        pair: [brands[a], brands[b]], observed: observed[k], expected: sorted.reduce((s, v) => s + v, 0) / deals,
        low: sorted[Math.floor(deals * 0.025)], high: sorted[Math.min(deals - 1, Math.floor(deals * 0.975))],
        p: Math.min(1, (2 * (1 + tail)) / (deals + 1)), histogram: { from, counts },
      }
    }),
  }
}

/** Holm's correction: the more pairs are tried, the stronger the evidence each one needs. */
export function holm(values: readonly number[]): number[] {
  const order = values.map((_, i) => i).sort((a, b) => values[a] - values[b])
  const out = new Array<number>(values.length)
  let floor = 0
  order.forEach((i, rank) => { floor = Math.max(floor, Math.min(1, values[i] * (values.length - rank))); out[i] = floor })
  return out
}
