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
