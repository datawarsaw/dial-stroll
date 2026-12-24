/**
 * White space: cities where competitors are listed and the focus brand is not.
 *
 * The fit of a city is the share of the focus brand's usual company that is already
 * there. Each other brand weighs as much as it overlaps with the focus brand elsewhere,
 * so a city full of brands that never appear beside yours scores low, however busy it is.
 *
 * A ranking like that is only worth reading if it carries signal, so `backtest` hides pairs
 * of cities, one with the focus brand and one without, and asks whether the score would have
 * told them apart. The result is shown next to the ranking.
 *
 * Nothing here measures demand, rent or sales. Absence means "not in this dataset".
 */
import { buildAffinity, similarity } from './affinity.ts'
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

/** Above this many pairs, cities without the brand are sampled at an even step. */
const MAX_PAIRS = 400_000

/**
 * Leave-pair-out AUC. Both cities of a pair are scored with weights learned without either.
 *
 * Hiding one city at a time looks simpler and is wrong here: removing a city with the brand
 * lowers the weights and removing one without it raises them, so cities that are identical
 * would come out ranked backwards. One set of weights per pair scores identical cities equal.
 */
export function backtest(cities: readonly City[], brands: readonly string[], focus: string): Backtest | null {
  const { shared, reach } = buildAffinity(cities, brands)
  const f = brands.indexOf(focus)
  if (f < 0) return null
  const present: boolean[][] = []
  const absent: boolean[][] = []
  for (const city of cities) {
    const row = brands.map((brand, b) => b !== f && city.counts.has(brand))
    // The focus brand alone in a city leaves nothing to score once it is hidden.
    if (row.includes(true)) (city.counts.has(focus) ? present : absent).push(row)
  }
  if (present.length < MIN_BACKTEST_CITIES || absent.length < MIN_BACKTEST_CITIES) return null

  const step = Math.max(1, Math.ceil((present.length * absent.length) / MAX_PAIRS))
  let wins = 0
  let pairs = 0
  for (const [k, p] of present.entries()) {
    // Each city starts somewhere else, so the order of the file cannot leave a group out.
    for (let i = (Math.imul(k, 2654435761) >>> 8) % step; i < absent.length; i += step) {
      const n = absent[i]
      let lead = 0
      for (let b = 0; b < brands.length; b += 1) {
        // A brand in both cities or in neither moves both scores alike.
        if (p[b] === n[b]) continue
        const both = shared[f][b] - (p[b] ? 1 : 0)
        const either = reach[f] + reach[b] - shared[f][b] - 1 - (n[b] ? 1 : 0)
        const weight = either > 0 ? both / either : 0
        lead += p[b] ? weight : -weight
      }
      wins += Math.abs(lead) < 1e-12 ? 0.5 : lead > 0 ? 1 : 0
      pairs += 1
    }
  }
  const size = (row: boolean[]) => row.filter(Boolean).length
  return { present: present.length, absent: absent.length, auc: wins / pairs, baselineAuc: auc(present.map(size), absent.map(size)) }
}

/** Rank-based AUC. Ties count as half. */
export function auc(positives: readonly number[], negatives: readonly number[]): number {
  let wins = 0
  for (const p of positives) for (const n of negatives) wins += p > n ? 1 : p === n ? 0.5 : 0
  return wins / (positives.length * negatives.length)
}
