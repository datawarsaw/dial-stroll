import type { City } from '../core/cities.ts'
import { distanceKm } from '../core/geo.ts'
import type { AtlasMapProps } from './AtlasMap.tsx'

export function mapLabels(cities: readonly City[], streets: readonly City[]): AtlasMapProps['labels'] {
  const byFame = [...cities].sort((a, b) => b.places.length - a.places.length)
  // Brands write one city as Warsaw and Warszawa. The name most of them use stands for both.
  const named = byFame.filter((c, i) => !byFame.slice(0, i).some((other) => distanceKm(other.at, c.at) < 30))
  const label = (street: boolean) => (c: City) => ({ label: c.label, at: c.at, rank: -c.places.length, street })
  return [...named.map(label(false)), ...streets.map(label(true))]
}
