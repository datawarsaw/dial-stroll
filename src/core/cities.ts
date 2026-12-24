import { centre } from './geo.ts'
import type { LngLat, Place } from './types.ts'

export interface City {
  key: string
  label: string
  country: string
  at: LngLat
  places: Place[]
  /** Number of places per brand. A brand that is absent here has no entry. */
  counts: Map<string, number>
}

/** Folds case, accents, dashes and spacing. */
export function fold(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/ł/g, 'l').replace(/Ł/g, 'L')
    .toLowerCase()
    .replace(/[\s\-–.]+/g, ' ')
    .trim()
}

/**
 * `Milano (MI)` and `MILANO` are one city. The qualifier is dropped from city names only:
 * `Korea (North)` and `Korea (South)` are not one country.
 */
export const cityKey = (place: Pick<Place, 'city' | 'country'>): string =>
  `${fold(place.country)}|${fold(place.city.replace(/\s*\([^)]*\)\s*$/, '') || place.city)}`

export function buildCities(places: readonly Place[]): City[] {
  const groups = new Map<string, Place[]>()
  for (const place of places) {
    if (!place.city) continue
    const key = cityKey(place)
    const group = groups.get(key)
    if (group) group.push(place)
    else groups.set(key, [place])
  }
  return [...groups].map(([key, members]) => {
    const counts = new Map<string, number>()
    for (const { brand } of members) counts.set(brand, (counts.get(brand) ?? 0) + 1)
    return { key, label: members[0].city, country: members[0].country, at: centre(members.map((m) => m.at)), places: members, counts }
  })
}
