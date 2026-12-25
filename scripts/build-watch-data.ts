/**
 * Builds `public/data/watches.geojson` from store lists published by All the Places (CC0).
 *
 *   node scripts/build-watch-data.ts <folder with the .geojson files> <date of the run>
 *
 * It keeps only what the atlas shows: brand, shop name, address, position and link.
 * Phone numbers, e-mail addresses and opening hours are dropped. Nothing is added by hand
 * except the corrections in `watch-data-fixes.json`, each with its reason.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { buildFeature, type WatchFeature, type WatchFixes } from '../src/core/watchdata.ts'

const [folder, date] = process.argv.slice(2)
if (!folder || !/^\d{4}-\d\d-\d\d$/.test(date ?? '')) throw new Error('Usage: node scripts/build-watch-data.ts <folder> <YYYY-MM-DD>')
const fixes = JSON.parse(readFileSync(new URL('./watch-data-fixes.json', import.meta.url), 'utf8')) as WatchFixes

const kept: object[] = []
const tally: Record<string, { read: number; kept: number }> = {}
const used = new Set<string>()
for (const file of readdirSync(folder).filter((f) => f.endsWith('.geojson') && !fixes.partial[f.replace('.geojson', '')]).sort()) {
  const features = (JSON.parse(readFileSync(join(folder, file), 'utf8')) as { features: WatchFeature[] }).features
  features.forEach((raw, index) => {
    const built = buildFeature(file, index, raw, fixes, date)
    if (built.changed) used.add(built.id)
    const count = tally[built.brand] ??= { read: 0, kept: 0 }
    count.read += 1
    if (built.excluded) { used.add(built.id); return }
    if (!built.feature) return
    kept.push(built.feature)
    if (built.feature.properties.streetName) used.add(built.id)
    count.kept += 1
  })
}
const stale = [...fixes.exclude, ...fixes.set, ...(fixes.streets ?? [])].filter((f) => !used.has(f.id))
if (stale.length) console.warn('Fixes that match nothing:', stale)
const header = { type: 'FeatureCollection', source: 'All the Places, https://www.alltheplaces.xyz/', licence: 'CC0-1.0', capturedAt: date }
writeFileSync(new URL('../public/data/watches.geojson', import.meta.url),
  `${JSON.stringify(header).slice(0, -1)},"features":[\n${kept.map((f) => JSON.stringify(f)).join(',\n')}\n]}\n`)
console.table(tally)
