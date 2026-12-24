import type { City } from './cities.ts'

/**
 * How often two brands share a city: the cities both are in, divided by the cities
 * either is in (Jaccard). It describes co-location in the dataset. It does not say why.
 */
export interface Affinity {
  brands: string[]
  /** Number of cities per brand. */
  reach: number[]
  /** Number of cities each pair shares. */
  shared: number[][]
}

export function buildAffinity(cities: readonly City[], brands: readonly string[]): Affinity {
  const index = new Map(brands.map((brand, i) => [brand, i]))
  const shared = brands.map(() => brands.map(() => 0))
  for (const city of cities) {
    const present = [...city.counts.keys()].map((b) => index.get(b)).filter((i) => i !== undefined)
    for (const a of present) for (const b of present) shared[a][b] += 1
  }
  return { brands: [...brands], reach: shared.map((row, i) => row[i]), shared }
}

export function similarity(affinity: Affinity, a: number, b: number): number {
  const both = affinity.shared[a][b]
  const either = affinity.reach[a] + affinity.reach[b] - both
  return either > 0 ? both / either : 0
}

/** Orders brands so that neighbours in the matrix keep similar company (greedy chain). */
export function orderBySimilarity(affinity: Affinity, start: number): number[] {
  const left = new Set(affinity.brands.map((_, i) => i))
  const order: number[] = []
  let current = start
  while (left.size > 0) {
    left.delete(current)
    order.push(current)
    let best = -1
    let next = -1
    for (const candidate of left) {
      const value = similarity(affinity, current, candidate)
      if (value > best) { best = value; next = candidate }
    }
    current = next
  }
  return order
}

/** The brand that overlaps most with this one, or null when the brand is unknown or no brand overlaps it. */
export function closestBrand(affinity: Affinity, brand: string): string | null {
  const from = affinity.brands.indexOf(brand)
  if (from < 0) return null
  let best: number | null = null
  affinity.brands.forEach((_, i) => {
    if (i !== from && similarity(affinity, from, i) > 0 && (best === null || similarity(affinity, from, i) > similarity(affinity, from, best))) best = i
  })
  return best === null ? null : affinity.brands[best]
}
