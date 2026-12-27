/**
 * Turns one store-list feature into what the atlas keeps: brand, shop name, address,
 * position and link. Shared by the data build (scripts/build-watch-data.ts) and its tests.
 * The store lists are published as CC0; phone numbers, e-mail addresses and opening
 * hours are dropped here.
 */
import { distanceKm } from './geo.ts'
import type { LngLat } from './types.ts'

export interface WatchFeature {
  properties: Record<string, string | undefined>
  geometry: { type: string; coordinates: unknown } | null
}

export interface WatchFixes {
  /** Lists left out whole: an incomplete brand would look absent from streets where it has a shop. */
  partial: Record<string, string>
  exclude: Array<{ id: string; reason: string }>
  /** Shops whose number changed between an earlier list and the current one. Only an earlier list needs them. */
  renumbered?: Array<{ earlier: string; id: string; reason: string }>
  /** The name people use, where the list has the company's. */
  brands?: Record<string, string>
  /** Entries of one list that are not shops, told by their name. */
  skip?: Array<{ list: string; name: string; reason: string }>
  set: Array<{ id: string; values: Record<string, string>; reason: string }>
  /** Better names for streets, each attached to one shop on that street. */
  streets?: Array<{ id: string; label: string }>
}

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

/** Escapes text so that a RegExp matches it literally, character for character. */
export const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

export interface KeptFeature {
  type: 'Feature'
  properties: {
    id: string; brand: string; name: string; country: string; city: string
    address: string; streetName?: string; precision: string; source: string; capturedAt: string
  }
  geometry: { type: 'Point'; coordinates: LngLat }
}

export interface BuiltFeature {
  id: string
  brand: string
  /** Set when a `fixes.set` entry matched this feature. */
  changed: boolean
  /** Left out whole by `fixes.exclude`. */
  excluded: boolean
  /** The feature to ship, or null when it is excluded or is not a Point. */
  feature: KeptFeature | null
}

/** Rounded to six places, as the shipped data has always been. Throws on anything else. */
function coordinates(where: string, value: unknown): LngLat {
  if (!Array.isArray(value) || value.length < 2 || !value.every((n) => typeof n === 'number' && Number.isFinite(n))) {
    throw new Error(`${where}: coordinates are not two finite numbers.`)
  }
  const [lng, lat] = value
  if (Math.abs(lng) > 180 || Math.abs(lat) > 90) {
    throw new Error(`${where}: coordinates out of range (longitude ${lng}, latitude ${lat}).`)
  }
  return value.map((n) => Number(n.toFixed(6))) as LngLat
}

/**
 * One feature of one file. The error names the file and the feature (counting from 1) when
 * the ref, the brand or the coordinates are missing or invalid. A feature that is excluded
 * or is not a Point is left out, as before.
 */
export function buildFeature(file: string, index: number, raw: WatchFeature, fixes: WatchFixes, date: string): BuiltFeature {
  const where = `${file} feature ${index + 1}`
  const ref = raw.properties?.ref
  if (typeof ref !== 'string' || ref.trim() === '') throw new Error(`${where}: no ref.`)
  const id = `${file.replace('.geojson', '')}:${ref.replace(/^.*#/, '')}`
  const change = fixes.set.find((f) => f.id === id)
  const p = { ...raw.properties, ...change?.values }
  const brand = fixes.brands?.[p.brand ?? ''] ?? p.brand
  if (typeof brand !== 'string' || brand.trim() === '') throw new Error(`${where}: no brand.`)
  if (fixes.exclude.some((f) => f.id === id)) return { id, brand, changed: change !== undefined, excluded: true, feature: null }
  const skipped = fixes.skip?.some((s) => id.startsWith(`${s.list}:`) && new RegExp(s.name, 'i').test(p.branch ?? p.name ?? ''))
  if (skipped || raw.geometry?.type !== 'Point') return { id, brand, changed: change !== undefined, excluded: false, feature: null }
  const at = coordinates(where, raw.geometry.coordinates)
  const country = p['addr:country'] ?? ''
  const centre = CENTRES.find(([, code, lng, lat, km]) => code === country && distanceKm(at, [lng, lat]) <= km)
  // A corrected city wins over the centre nearby: Sharjah lies next to Dubai.
  const city = change?.values['addr:city'] ?? centre?.[0] ?? tidy(p['addr:city'])
  // Japanese lists put a remark on opening hours in the name. Brands repeat their own name in the branch. What is left says which shop it is.
  const branch = tidy((p.branch ?? p.name)?.replace(/\s*[(（][^)）]*営業時間[^)）]*[)）]/, '')).replace(new RegExp(`\\b(${escapeRegExp(brand)}( & co\\b\\.?)?|boutique|corporate)(?!\\p{L})`, 'giu'), ' ').replace(/^[\s\-–,()]+|[\s\-–,(]+$/g, '').replace(/\s+/g, ' ')
  const street = fixes.streets?.find((s) => s.id === id)?.label
  const link = /^https:\/\//.test(p.website ?? '') ? p.website! : ''
  return {
    id, brand, changed: change !== undefined, excluded: false,
    feature: {
      type: 'Feature',
      properties: {
        id, brand, name: `${brand} ${branch || city}`.trim(),
        country, city, address: tidy(p['addr:street_address'] ?? p['addr:full']), ...(street && { streetName: street }), precision: 'address', source: link, capturedAt: date,
      },
      geometry: { type: 'Point', coordinates: at },
    },
  }
}
