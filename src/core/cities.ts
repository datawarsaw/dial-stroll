import { centre, distanceKm } from './geo.ts'
import type { LngLat, Place } from './types.ts'

export interface City {
  key: string
  label: string
  /** Set for a street: the city it is in. */
  town?: string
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

/** Places that share a city name but lie further apart than this are in different cities. */
export const CITY_SPAN_KM = 40

export function buildCities(places: readonly Place[]): City[] {
  const names = new Map<string, Place[][]>()
  for (const place of places) {
    if (!place.city) continue
    const key = cityKey(place)
    const areas = names.get(key)
    // Many villages share a name. Each group is anchored at its first place.
    const area = areas?.find((members) => distanceKm(members[0].at, place.at) <= CITY_SPAN_KM)
    if (area) area.push(place)
    else if (areas) areas.push([place])
    else names.set(key, [[place]])
  }
  const groups = [...names].flatMap(([key, areas]) => areas.map((members, i): [string, Place[]] => [i ? `${key}#${i + 1}` : key, members]))
  return groups.map(([key, members]) => {
    const counts = new Map<string, number>()
    for (const { brand } of members) counts.set(brand, (counts.get(brand) ?? 0) + 1)
    return { key, label: members[0].city, country: members[0].country, at: centre(members.map((m) => m.at)), places: members, counts }
  })
}
