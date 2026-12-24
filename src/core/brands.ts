import { fold } from './cities.ts'
import type { Place } from './types.ts'

/** Names the user gave to brands in the file. Two brands with one name become one. */
export type Renames = Readonly<Record<string, string>>

export function renameBrands(places: readonly Place[], renames: Renames): Place[] {
  return places.map((p) => {
    const name = Object.hasOwn(renames, p.brand) ? renames[p.brand].trim() : ''
    return name && name !== p.brand ? { ...p, brand: name } : p
  })
}

/** Chains often list each shop format as a brand: `Alfa Express`, `Alfa Market`. */
export function formatsOfOneChain(brands: readonly string[]): Map<string, string[]> {
  const chains = new Map<string, string[]>()
  for (const brand of brands) {
    const first = brand.split(' ')[0]
    if (first.length < 4) continue
    chains.set(first, [...(chains.get(first) ?? []), brand])
  }
  return new Map([...chains].filter(([, members]) => members.length > 1))
}

/** Gives an earlier snapshot the spelling of the current one, so `POLAND` and `Poland` are compared as one. */
export function alignSpelling(earlier: readonly Place[], current: readonly Place[]): Place[] {
  const brands = new Map(current.map((p) => [fold(p.brand), p.brand]))
  const countries = new Map(current.map((p) => [fold(p.country), p.country]))
  return earlier.map((p) => ({
    ...p, brand: brands.get(fold(p.brand)) ?? p.brand, country: countries.get(fold(p.country)) ?? p.country,
  }))
}
