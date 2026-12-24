/**
 * White space: cities where competitors are listed and the focus brand is not, those with
 * the most competing brands first.
 *
 * The order is deliberately plain. A score that weighted brands by how often they appear
 * beside the focus brand, and a model with population and income, were both tested and did
 * not beat the plain count by enough to earn their complexity. See docs/method.md.
 *
 * A ranking is only worth reading if it carries signal, and that differs a lot by brand, so
 * `testRanking` asks how well the same count tells apart the cities the brand is really in.
 *
 * Nothing here measures demand, rent or sales. Absence means "not in this dataset".
 */
import { cityKey, type City } from './cities.ts'
import { isApproximate } from './geo.ts'
import type { Place } from './types.ts'

export interface Candidate {
  city: City
  competingBrands: number
  competitors: number
  /** The focus brand is in this street's city, but the file does not say where. The gap may not be real. */
  unsure: boolean
}

export interface RankingTest {
  present: number
  absent: number
  /** Chance that a city with the brand has more competing brands than one without it. 0.5 is a coin toss. */
  auc: number
  /** True when every compared pair ties, so the 50% says nothing about the ranking. */
  allTied: boolean
}

/** Works for cities and for streets. `places` is only needed to spot gaps that may not be real. */
export function findWhitespace(cities: readonly City[], focus: string, minBrands: number, places: readonly Place[] = []): Candidate[] {
  const vague = new Set(places.filter((p) => p.brand === focus && isApproximate(p)).map(cityKey))
  return cities
    .filter((city) => !city.counts.has(focus) && city.counts.size >= minBrands)
    .map((city) => ({
      city, competingBrands: city.counts.size, competitors: city.places.length,
      unsure: city.town !== undefined && vague.has(cityKey({ city: city.town, country: city.country })),
    }))
    .sort((a, b) => b.competingBrands - a.competingBrands || b.competitors - a.competitors || a.city.key.localeCompare(b.city.key))
}

/** Too few cities on either side make the figure meaningless, so none is given. */
export const MIN_TEST_CITIES = 8

/**
 * Cities where the focus brand stands alone are left out: they have no competitors to count.
 * A street exists only because three brands stand there, so for streets pass 3. Otherwise a
 * street that qualifies thanks to the focus brand itself would drag the figure down.
 */
export function testRanking(cities: readonly City[], focus: string, minOthers = 1): RankingTest | null {
  const present: number[] = []
  const absent: number[] = []
  for (const city of cities) {
    const has = city.counts.has(focus)
    const others = city.counts.size - (has ? 1 : 0)
    if (others >= minOthers) (has ? present : absent).push(others)
  }
  if (present.length < MIN_TEST_CITIES || absent.length < MIN_TEST_CITIES) return null
  // Every pair ties exactly when all the counted values are one and the same.
  const allTied = new Set([...present, ...absent]).size === 1
  return { present: present.length, absent: absent.length, auc: auc(present, absent), allTied }
}

/** Share of pairs in which the positive is larger. Ties count as half. */
export function auc(positives: readonly number[], negatives: readonly number[]): number {
  const tally = new Map<number, [number, number]>()
  const add = (value: number, side: 0 | 1) => {
    const entry = tally.get(value) ?? [0, 0]
    entry[side] += 1
    tally.set(value, entry)
  }
  positives.forEach((v) => add(v, 0))
  negatives.forEach((v) => add(v, 1))
  let below = 0
  let wins = 0
  for (const [, [p, n]] of [...tally].sort((a, b) => a[0] - b[0])) {
    wins += p * (below + n / 2)
    below += n
  }
  return wins / (positives.length * negatives.length)
}
