/**
 * Builds `public/data/reported.geojson`: shops of brands without an open store list, as Overture Maps
 * Places reports them on the streets of the atlas. Nobody has checked them, so the app names them
 * beside a street and never counts them.
 *
 *   node scripts/build-reported.ts <watch-places.csv> <date of the Overture release>
 *
 * The columns of the CSV and how to make it are in docs/data.md.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { distanceKm } from '../src/core/geo.ts'
import { importTable, readTable, tableMapping } from '../src/core/importer.ts'
import { buildStreets, STREET_GAP_KM } from '../src/core/streets.ts'
import { reportedBrand } from '../src/core/reported.ts'
import type { LngLat } from '../src/core/types.ts'

const [file, date] = process.argv.slice(2)
if (!file || !/^\d{4}-\d\d-\d\d$/.test(date ?? '')) throw new Error('Usage: node scripts/build-reported.ts <watch-places.csv> <YYYY-MM-DD>')
const data = new URL('../public/data/', import.meta.url)

const table = readTable('watches.geojson', readFileSync(new URL('watches.geojson', data), 'utf8'))
const listed = importTable(table, tableMapping(table)).places
/** A brand with an open list is in the atlas already. */
const known = new Set(listed.map((p) => p.brand))
const onStreets = buildStreets(listed).flatMap((s) => s.places)

const kept: Array<{ brand: string; at: LngLat; feature: object }> = []
const rows = readTable('places.csv', readFileSync(file, 'utf8')).rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, String(v ?? '')])))
for (const row of rows.sort((a, b) => Number(b.confidence) - Number(a.confidence) || (a.id < b.id ? -1 : 1))) {
  const brand = reportedBrand(row)
  if (!brand || known.has(brand)) continue
  const at: LngLat = [Number(Number(row.lon).toFixed(6)), Number(Number(row.lat).toFixed(6))]
  const near = onStreets.map((p) => ({ p, km: distanceKm(p.at, at) })).reduce((a, b) => (b.km < a.km ? b : a))
  if (near.km > STREET_GAP_KM) continue
  // The same shop often comes from several sources a few doors apart. The surest one stays.
  if (kept.some((k) => k.brand === brand && distanceKm(k.at, at) <= STREET_GAP_KM)) continue
  // City and country as the atlas writes them, from the shop next to it.
  kept.push({ brand, at, feature: { type: 'Feature', properties: { id: `overture:${row.id}`, brand, name: row.name, country: near.p.country, city: near.p.city, address: row.address_freeform, precision: 'address', source: 'https://overturemaps.org/', capturedAt: date }, geometry: { type: 'Point', coordinates: at } } })
}
kept.sort((a, b) => a.brand.localeCompare(b.brand, 'en') || a.at[0] - b.at[0])
const header = { type: 'FeatureCollection', source: 'Overture Maps Foundation, https://overturemaps.org/', licence: 'CDLA-Permissive-2.0', capturedAt: date }
writeFileSync(new URL('reported.geojson', data), `${JSON.stringify(header).slice(0, -1)},"features":[\n${kept.map((k) => JSON.stringify(k.feature)).join(',\n')}\n]}\n`)
const tally: Record<string, number> = {}
for (const { brand } of kept) tally[brand] = (tally[brand] ?? 0) + 1
console.table(tally)
