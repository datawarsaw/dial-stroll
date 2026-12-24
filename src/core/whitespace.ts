/**
 * White space: cities where competitors are listed and the focus brand is not.
 *
 * The fit of a city is the share of the focus brand's usual company that is already
 * there. Each other brand weighs as much as it overlaps with the focus brand elsewhere,
 * so a city full of brands that never appear beside yours scores low, however busy it is.
 *
 * A ranking like that is only worth reading if it carries signal, so `backtest` hides the
 * focus brand city by city and asks whether the score would have pointed at the cities it
 * is really in. The result is shown next to the ranking.
 *
 * Nothing here measures demand, rent or sales. Absence means "not in this dataset".
 */
import { buildAffinity, similarity, type Affinity } from './affinity.ts'
import type { City } from './cities.ts'

export interface Candidate {
  city: City
  /** 0 to 1. */
  fit: number
  competitors: number
  competingBrands: number
  /** Brands present here that weigh most, strongest first. */
  reasons: Array<{ brand: string; weight: number }>
}

export interface Backtest {
  present: number
  absent: number
  /** Chance that a city with the brand outranks one without it. 0.5 is a coin toss. */
  auc: number
  /** The same test for the plain count of competing brands. */
  baselineAuc: number
}

export interface WhitespaceOptions {
  focus: string
  minBrands: number
  country: string | null
}

export function findWhitespace(cities: readonly City[], brands: readonly string[], options: WhitespaceOptions): Candidate[] {
  const affinity = buildAffinity(cities, brands)
  const f = brands.indexOf(options.focus)
  if (f < 0) return []
  const weights = brands.map((_, b) => (b === f ? 0 : similarity(affinity, f, b)))
  const total = weights.reduce((sum, w) => sum + w, 0)

  const found: Candidate[] = []
  for (const city of cities) {
    if (city.counts.has(options.focus)) continue
    if (options.country && city.country !== options.country) continue
    if (city.counts.size < options.minBrands) continue
    const reasons = [...city.counts.keys()]
      .map((brand) => ({ brand, weight: weights[brands.indexOf(brand)] ?? 0 }))
      .sort((a, b) => b.weight - a.weight || a.brand.localeCompare(b.brand))
    found.push({
      city,
      fit: total > 0 ? reasons.reduce((sum, r) => sum + r.weight, 0) / total : 0,
      competitors: city.places.length,
      competingBrands: city.counts.size,
      reasons,
    })
  }
  return found.sort((a, b) =>
    b.fit - a.fit || b.competitors - a.competitors || a.city.key.localeCompare(b.city.key))
}

/** Too few cities on either side make the figure meaningless, so none is given. */
export const MIN_BACKTEST_CITIES = 8

export function backtest(cities: readonly City[], brands: readonly string[], focus: string): Backtest | null {
  const affinity = buildAffinity(cities, brands)
  const f = brands.indexOf(focus)
  if (f < 0) return null
  const present: Array<[number, number]> = []
  const absent: Array<[number, number]> = []
  for (const city of cities) {
    const others = [...city.counts.keys()].filter((b) => b !== focus).length
    // The focus brand alone in a city leaves nothing to score once it is hidden.
    if (others === 0) continue
    const has = city.counts.has(focus)
    ;(has ? present : absent).push([heldOutFit(affinity, f, city), others])
  }
  if (present.length < MIN_BACKTEST_CITIES || absent.length < MIN_BACKTEST_CITIES) return null
  return {
    present: present.length,
    absent: absent.length,
    auc: auc(present.map((s) => s[0]), absent.map((s) => s[0])),
    baselineAuc: auc(present.map((s) => s[1]), absent.map((s) => s[1])),
  }
}

/** The fit of one city, with weights learned from every other city. */
function heldOutFit(affinity: Affinity, f: number, city: City): number {
  const hasFocus = city.counts.has(affinity.brands[f])
  let score = 0
  let total = 0
  affinity.brands.forEach((brand, b) => {
    if (b === f) return
    const here = city.counts.has(brand)
    const both = affinity.shared[f][b] - (hasFocus && here ? 1 : 0)
    const either = affinity.reach[f] + affinity.reach[b] - affinity.shared[f][b] - (hasFocus || here ? 1 : 0)
    const weight = either > 0 ? both / either : 0
    total += weight
    if (here) score += weight
  })
  return total > 0 ? score / total : 0
}

/** Rank-based AUC. Ties count as half. */
export function auc(positives: readonly number[], negatives: readonly number[]): number {
  let wins = 0
  for (const p of positives) for (const n of negatives) wins += p > n ? 1 : p === n ? 0.5 : 0
  return wins / (positives.length * negatives.length)
}
