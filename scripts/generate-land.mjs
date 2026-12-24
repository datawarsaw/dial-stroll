/** Unpacks Natural Earth 1:50m countries (public domain) from the `world-atlas` package. */
import { readFileSync, writeFileSync } from 'node:fs'
import { feature, mesh } from 'topojson-client'

const world = JSON.parse(readFileSync('node_modules/world-atlas/countries-50m.json', 'utf8'))
const round = (v) => (Array.isArray(v) ? v.map(round) : Math.round(v * 1000) / 1000)

/**
 * The source rings run straight across the antimeridian, which a flat renderer draws as
 * a band around the world. Let longitudes run on past 180 instead; the map wraps them.
 * A ring that goes all the way round holds a pole, so it is closed along that pole.
 */
const unwrap = (ring) => {
  const out = [[...ring[0]]]
  for (let i = 1; i < ring.length; i += 1) {
    let lng = ring[i][0]
    while (lng - out[i - 1][0] > 180) lng -= 360
    while (lng - out[i - 1][0] < -180) lng += 360
    out.push([lng, ring[i][1]])
  }
  const [start, end] = [out[0][0], out[out.length - 1][0]]
  if (Math.abs(end - start) > 180) out.push([end, -90], [start, -90], [...out[0]])
  return out
}
const unwrapAll = ({ type, coordinates }) => ({
  type,
  coordinates: type === 'Polygon' ? coordinates.map(unwrap) : coordinates.map((polygon) => polygon.map(unwrap)),
})
const land = feature(world, world.objects.countries)
land.features = land.features.map(({ geometry, properties }) => ({
  type: 'Feature', properties: { name: properties.name },
  geometry: { type: geometry.type, coordinates: round(unwrapAll(geometry).coordinates) },
}))
const borders = mesh(world, world.objects.countries, (a, b) => a !== b)
writeFileSync('public/data/land.geojson', JSON.stringify(land))
writeFileSync('public/data/borders.geojson', JSON.stringify({ ...borders, coordinates: round(borders.coordinates.map((line) => { const o = unwrap([...line]); return Math.abs(o.at(-1)[0] - o[0][0]) > 180 ? line : o })) }))
