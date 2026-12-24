import type { LngLat, Place } from './types.ts'

/** IUGG mean radius. One sphere serves every market. */
export const EARTH_KM = 6371.0088
const RAD = Math.PI / 180

export function wrapLng(value: number): number {
  return ((((value + 180) % 360) + 360) % 360) - 180
}

/** Great-circle distance. Haversine keeps its precision at street scale. */
export function distanceKm(a: LngLat, b: LngLat): number {
  const lat1 = a[1] * RAD
  const lat2 = b[1] * RAD
  const sinLat = Math.sin((lat2 - lat1) / 2)
  const sinLng = Math.sin((wrapLng(b[0] - a[0]) * RAD) / 2)
  const h = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng
  return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** The mean position on the sphere, so a group that spans the antimeridian stays in place. */
export function centre(points: readonly LngLat[]): LngLat {
  let x = 0
  let y = 0
  let z = 0
  for (const [lng, lat] of points) {
    x += Math.cos(lat * RAD) * Math.cos(lng * RAD)
    y += Math.cos(lat * RAD) * Math.sin(lng * RAD)
    z += Math.sin(lat * RAD)
  }
  return [Math.atan2(y, x) / RAD, Math.atan2(z, Math.hypot(x, y)) / RAD]
}

/** A geodesic circle. Longitudes run on past 180 so the ring never tears. */
export function circleRing(at: LngLat, radiusKm: number, steps = 96): LngLat[] {
  const d = radiusKm / EARTH_KM
  const lat = at[1] * RAD
  const ring: LngLat[] = []
  for (let i = 0; i <= steps; i += 1) {
    const bearing = ((i % steps) / steps) * 2 * Math.PI
    const lat2 = Math.asin(Math.sin(lat) * Math.cos(d) + Math.cos(lat) * Math.sin(d) * Math.cos(bearing))
    const dLng = Math.atan2(
      Math.sin(bearing) * Math.sin(d) * Math.cos(lat),
      Math.cos(d) - Math.sin(lat) * Math.sin(lat2),
    )
    ring.push([at[0] + dLng / RAD, lat2 / RAD])
  }
  return ring
}

/** The smallest box around the points, crossing the antimeridian when that is shorter. */
export function bounds(points: readonly LngLat[]): [LngLat, LngLat] | null {
  if (points.length === 0) return null
  const lngs = points.map((p) => p[0]).sort((a, b) => a - b)
  // No spread into Math.min: a large file would overflow the call stack.
  let south = 90
  let north = -90
  for (const [, lat] of points) { south = Math.min(south, lat); north = Math.max(north, lat) }
  let gap = lngs[0] + 360 - lngs[lngs.length - 1]
  let west = lngs[0]
  let east = lngs[lngs.length - 1]
  for (let i = 1; i < lngs.length; i += 1) {
    if (lngs[i] - lngs[i - 1] > gap) {
      gap = lngs[i] - lngs[i - 1]
      west = lngs[i]
      east = lngs[i - 1] + 360
    }
  }
  return [[west, south], [east, north]]
}

export const isApproximate = (place: Pick<Place, 'precision'>): boolean => place.precision === 'city'
