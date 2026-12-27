import { cellToBoundary, cellToLatLng, latLngToCell } from 'h3-js'
import type { Feature, Polygon } from 'geojson'
import type { Place } from '../core/types.ts'

export const resolutionForZoom = (zoom: number): number => (zoom < 2.2 ? 1 : zoom < 4 ? 2 : zoom < 5.6 ? 3 : zoom < 7.2 ? 4 : zoom < 9 ? 5 : zoom < 10.5 ? 6 : zoom < 12 ? 7 : zoom < 13.5 ? 8 : zoom < 15 ? 9 : 10)

const SLIM = 0.52

/** Counts the given places per H3 cell. Runs on every filter change, so it always matches the map. */
export function densityCells(places: readonly Place[], resolution: number): Feature<Polygon>[] {
  const counts = new Map<string, number>()
  for (const { at, precision } of places) {
    // A city-level point has no business inside a cell that is smaller than a city.
    if (precision === 'city' && resolution >= 5) continue
    const cell = latLngToCell(at[1], at[0], resolution)
    counts.set(cell, (counts.get(cell) ?? 0) + 1)
  }
  let max = 1
  for (const count of counts.values()) max = Math.max(max, count)
  return [...counts].map(([cell, count]) => {
    const ring = cellToBoundary(cell, true) as [number, number][]
    // Slimmer than its cell, so that the map stays visible between the columns.
    const [midLat, midLng] = cellToLatLng(cell)
    // Unwrap a cell that crosses the antimeridian, or it is drawn around the world.
    const near = (lng: number) => (lng - midLng > 180 ? lng - 360 : lng - midLng < -180 ? lng + 360 : lng)
    const fixed = ring.map(([lng, lat]) => [midLng + (near(lng) - midLng) * SLIM, midLat + (lat - midLat) * SLIM])
    return {
      type: 'Feature',
      properties: { kind: 'cell', count, level: Math.sqrt(count / max) },
      geometry: { type: 'Polygon', coordinates: [fixed] },
    }
  })
}
