/**
 * What the dataset holds around a site that does not exist yet.
 * Distances are straight lines, not walking or driving times.
 */
import type { City } from './cities.ts'
import { distanceKm, isApproximate } from './geo.ts'
import type { LngLat, Place } from './types.ts'

export interface Neighbour { place: Place; km: number }

export interface SiteReport {
  competitors: Neighbour[]
  own: Neighbour[]
  /** Listings known only to city level inside the radius. Counted apart, never mixed in. */
  approximate: number
  brands: Array<{ brand: string; count: number; nearestKm: number }>
  nearestOwn: Neighbour | null
  /** Cities that already hold the focus brand and have the most similar mix of competitors. */
  lookalikes: Array<{ city: City; likeness: number }>
}

export function reportSite(at: LngLat, radiusKm: number, focus: string, places: readonly Place[], cities: readonly City[]): SiteReport {
  const competitors: Neighbour[] = []
  const own: Neighbour[] = []
  let approximate = 0
  let nearestOwn: Neighbour | null = null
  for (const place of places) {
    const km = distanceKm(at, place.at)
    if (isApproximate(place)) {
      if (km <= radiusKm) approximate += 1
      continue
    }
    if (place.brand === focus && (!nearestOwn || km < nearestOwn.km)) nearestOwn = { place, km }
    if (km <= radiusKm) (place.brand === focus ? own : competitors).push({ place, km })
  }
  competitors.sort((a, b) => a.km - b.km)
  own.sort((a, b) => a.km - b.km)

  const brands = new Map<string, { brand: string; count: number; nearestKm: number }>()
  for (const { place, km } of competitors) {
    const entry = brands.get(place.brand)
    if (entry) entry.count += 1
    else brands.set(place.brand, { brand: place.brand, count: 1, nearestKm: km })
  }

  const lookalikes = brands.size === 0 ? [] : cities
    .filter((city) => city.counts.has(focus) && city.counts.size > 1)
    .map((city) => {
      const others = [...city.counts.keys()].filter((b) => b !== focus)
      const both = others.filter((b) => brands.has(b)).length
      return { city, likeness: both / (others.length + brands.size - both) }
    })
    .filter((entry) => entry.likeness > 0)
    .sort((a, b) => b.likeness - a.likeness || b.city.places.length - a.city.places.length)
    .slice(0, 3)

  return {
    competitors, own, approximate, nearestOwn, lookalikes,
    brands: [...brands.values()].sort((a, b) => b.count - a.count || a.nearestKm - b.nearestKm),
  }
}
