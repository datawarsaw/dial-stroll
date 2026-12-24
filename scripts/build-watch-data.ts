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
import { distanceKm } from '../src/core/geo.ts'
import type { LngLat } from '../src/core/types.ts'

interface Feature { properties: Record<string, string | undefined>; geometry: { type: string; coordinates: LngLat } | null }
interface Fixes {
  /** Lists left out whole: an incomplete brand would look absent from streets where it has a shop. */
  partial: Record<string, string>
  exclude: Array<{ id: string; reason: string }>
  set: Array<{ id: string; values: Record<string, string>; reason: string }>
}

const [folder, date] = process.argv.slice(2)
if (!folder || !/^\d{4}-\d\d-\d\d$/.test(date ?? '')) throw new Error('Usage: node scripts/build-watch-data.ts <folder> <YYYY-MM-DD>')
const fixes = JSON.parse(readFileSync(new URL('./watch-data-fixes.json', import.meta.url), 'utf8')) as Fixes

/**
 * The same city is written in several scripts, or as one of its wards. Near these centres the
 * common English name is used, so that a city is counted once. [name, country, lng, lat, km]
 */
const CENTRES: Array<[string, string, number, number, number]> = [
  ['Tokyo', 'JP', 139.74, 35.68, 14], ['Yokohama', 'JP', 139.63, 35.45, 8], ['Osaka', 'JP', 135.50, 34.68, 10], ['Kyoto', 'JP', 135.76, 35.01, 8],
  ['Kobe', 'JP', 135.19, 34.69, 7], ['Nagoya', 'JP', 136.90, 35.17, 10], ['Fukuoka', 'JP', 130.40, 33.59, 9], ['Sapporo', 'JP', 141.35, 43.06, 10],
  ['Sendai', 'JP', 140.88, 38.26, 9], ['Hiroshima', 'JP', 132.46, 34.39, 9], ['Kanazawa', 'JP', 136.65, 36.57, 8], ['Okayama', 'JP', 133.92, 34.66, 8],
  ['Niigata', 'JP', 139.05, 37.92, 8], ['Takamatsu', 'JP', 134.05, 34.34, 8],
  ['Seoul', 'KR', 126.98, 37.54, 15], ['Busan', 'KR', 129.10, 35.16, 14], ['Daegu', 'KR', 128.60, 35.87, 10], ['Daejeon', 'KR', 127.38, 36.35, 10],
  ['Shanghai', 'CN', 121.47, 31.22, 25], ['Beijing', 'CN', 116.41, 39.92, 25], ['Nanjing', 'CN', 118.79, 32.05, 20], ['Shenzhen', 'CN', 114.06, 22.54, 25],
  ['Chengdu', 'CN', 104.07, 30.64, 20], ['Xi’an', 'CN', 108.95, 34.25, 20], ['Hangzhou', 'CN', 120.18, 30.26, 20], ['Changsha', 'CN', 112.98, 28.2, 20],
  ['Luoyang', 'CN', 112.44, 34.65, 20], ['Wuhan', 'CN', 114.3, 30.58, 20], ['Nanchang', 'CN', 115.88, 28.69, 25], ['Changzhou', 'CN', 119.96, 31.78, 15],
  ['Jiaxing', 'CN', 120.76, 30.76, 15], ['Haikou', 'CN', 110.3, 20.02, 20], ['Sanya', 'CN', 109.6, 18.29, 30], ['Dalian', 'CN', 121.62, 38.91, 20],
  ['Jinan', 'CN', 117.02, 36.66, 20], ['Lanzhou', 'CN', 103.83, 36.06, 40], ['Taizhou', 'CN', 119.92, 32.46, 30], ['Shenyang', 'CN', 123.43, 41.8, 20],
  ['Taipei', 'TW', 121.55, 25.04, 10], ['Almaty', 'KZ', 76.93, 43.24, 15], ['Baku', 'AZ', 49.85, 40.38, 15],
  ['Mexico City', 'MX', -99.17, 19.42, 18], ['Munich', 'DE', 11.58, 48.14, 10], ['Cologne', 'DE', 6.96, 50.94, 8], ['Zurich', 'CH', 8.54, 47.37, 6],
  ['Geneva', 'CH', 6.15, 46.2, 5], ['Milan', 'IT', 9.19, 45.47, 8], ['Rome', 'IT', 12.48, 41.9, 10], ['Vienna', 'AT', 16.37, 48.21, 10],
  ['Florence', 'IT', 11.26, 43.77, 6], ['Venice', 'IT', 12.33, 45.44, 5], ['Istanbul', 'TR', 29, 41.05, 25], ['Copenhagen', 'DK', 12.58, 55.68, 7],
  ['Bangkok', 'TH', 100.54, 13.74, 15], ['Kuala Lumpur', 'MY', 101.7, 3.15, 9], ['Singapore', 'SG', 103.83, 1.3, 25], ['Macau', 'MO', 113.55, 22.17, 15], ['Hong Kong', 'HK', 114.17, 22.3, 40],
  ['Dubai', 'AE', 55.27, 25.17, 30], ['New York', 'US', -73.97, 40.76, 5], ['London', 'GB', -0.14, 51.51, 12], ['Paris', 'FR', 2.33, 48.87, 7],
]

/** `LAS VEGAS` becomes `Las Vegas`. Text that already has small letters stays as it is. */
const calm = (text: string): string => (/\p{Ll}/u.test(text) ? text
  : text.toLowerCase().replace(/(^|[^\p{L}\p{N}'’])(\p{L})/gu, (_, before: string, letter: string) => before + letter.toUpperCase()))
const tidy = (text = ''): string => calm(text.replace(/<[^>]*>/g, ' ').replace(/\p{Cf}/gu, '').replace(/\s+/g, ' ').replace(/^[\s,.-]+|[\s,-]+$/g, '').trim())

const kept: object[] = []
const tally: Record<string, { read: number; kept: number }> = {}
const used = new Set<string>()
for (const file of readdirSync(folder).filter((f) => f.endsWith('.geojson') && !fixes.partial[f.replace('.geojson', '')]).sort()) {
  for (const { properties: raw, geometry } of (JSON.parse(readFileSync(join(folder, file), 'utf8')) as { features: Feature[] }).features) {
    const id = `${file.replace('.geojson', '')}:${raw.ref!.replace(/^.*#/, '')}`
    const change = fixes.set.find((f) => f.id === id)
    if (change) used.add(id)
    const p = { ...raw, ...change?.values }
    const brand = p.brand!
    const count = tally[brand] ??= { read: 0, kept: 0 }
    count.read += 1
    if (fixes.exclude.some((f) => f.id === id)) { used.add(id); continue }
    if (geometry?.type !== 'Point') continue
    const at = geometry.coordinates.map((n) => Number(n.toFixed(6))) as LngLat
    const country = p['addr:country'] ?? ''
    const centre = CENTRES.find(([, code, lng, lat, km]) => code === country && distanceKm(at, [lng, lat]) <= km)
    const city = centre?.[0] ?? tidy(p['addr:city'])
    // Brands repeat their own name in the branch. What is left says which shop it is.
    const branch = tidy(p.branch ?? p.name).replace(new RegExp(`\\b(${brand}|boutique|corporate)\\b`, 'gi'), ' ').replace(/^[\s\-–,()]+|[\s\-–,(]+$/g, '').replace(/\s+/g, ' ')
    const link = /^https:\/\//.test(p.website ?? '') ? p.website! : ''
    kept.push({
      type: 'Feature',
      properties: {
        id, brand, name: `${brand} ${branch || city}`.trim(),
        country, city, address: tidy(p['addr:street_address'] ?? p['addr:full']), precision: 'address', source: link, capturedAt: date,
      },
      geometry: { type: 'Point', coordinates: at },
    })
    count.kept += 1
  }
}
const stale = [...fixes.exclude, ...fixes.set].filter((f) => !used.has(f.id))
if (stale.length) console.warn('Fixes that match nothing:', stale)
const header = { type: 'FeatureCollection', source: 'All the Places, https://www.alltheplaces.xyz/', licence: 'CC0-1.0', capturedAt: date }
writeFileSync(new URL('../public/data/watches.geojson', import.meta.url),
  `${JSON.stringify(header).slice(0, -1)},"features":[\n${kept.map((f) => JSON.stringify(f)).join(',\n')}\n]}\n`)
console.table(tally)
