/**
 * Reads a user's file into places. Everything happens in the browser.
 * A row with an error is left out and reported; a row with a warning is kept and reported.
 */
import { CITY_SPAN_KM, cityKey, fold } from './cities.ts'
import { centre, distanceKm } from './geo.ts'
import { PRECISIONS, type LngLat, type Place, type Precision } from './types.ts'

export const FIELDS = ['id', 'brand', 'name', 'country', 'city', 'address', 'streetName', 'precision', 'source', 'capturedAt', 'lng', 'lat'] as const
export type Field = (typeof FIELDS)[number]
export type Mapping = Partial<Record<Field, string>>
type Row = Record<string, unknown>

export interface Issue { level: 'error' | 'warning'; file: string; row: number; id: string; message: string }
export interface Table {
  kind: 'csv' | 'geojson'
  columns: string[]
  rows: Row[]
  /** Which file each row came from, and its place in that file. Only set when files are joined. */
  origins?: Array<{ file: string; index: number }>
}
export interface ImportResult { places: Place[]; issues: Issue[]; total: number }

// The `addr…`, `ref` and `…uri` names are how All the Places publishes store lists.
const ALIASES: Record<Field, string[]> = {
  id: ['id', 'storeid', 'locationid', 'placeid', 'identyfikator', 'ref'],
  brand: ['brand', 'marka', 'chain', 'banner', 'company'],
  name: ['name', 'nazwa', 'storename', 'title'],
  country: ['country', 'kraj', 'countryname', 'countrycode', 'addrcountry'],
  city: ['city', 'miasto', 'town', 'locality', 'addrcity'],
  address: ['addrfull', 'fulladdress', 'address', 'adres', 'addrstreetaddress', 'streetaddress', 'street', 'ulica', 'addrstreet'],
  streetName: ['streetname'],
  precision: ['precision', 'locationprecision', 'accuracy', 'dokladnosc'],
  source: ['source', 'sourceurl', 'url', 'zrodlo', 'website', 'sourceuri'],
  capturedAt: ['capturedat', 'captured', 'date', 'data', 'snapshotdate'],
  lng: ['lng', 'lon', 'long', 'longitude', 'x', 'dlugosc', 'dlugoscgeograficzna'],
  lat: ['lat', 'latitude', 'y', 'szerokosc', 'szerokoscgeograficzna'],
}

const plain = (value: string): string =>
  value.normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/[łŁ]/g, 'l').toLowerCase().replace(/[^a-z0-9]/g, '')

export function guessMapping(columns: readonly string[]): Mapping {
  const mapping: Mapping = {}
  for (const field of FIELDS) {
    for (const alias of ALIASES[field]) {
      const column = columns.find((c) => plain(c) === alias)
      if (column !== undefined) { mapping[field] = column; break }
    }
  }
  return mapping
}

/** RFC 4180 reader: quoted fields, doubled quotes, line breaks in quotes. */
export function parseCsv(text: string): Array<{ cells: string[]; line: number }> {
  const input = text.replace(/^\uFEFF/, '')
  const firstLine = input.slice(0, input.search(/[\r\n]|$/))
  const delimiter = [',', ';', '\t'].map((d) => ({ d, n: firstLine.split(d).length })).sort((a, b) => b.n - a.n)[0].d
  const rows: Array<{ cells: string[]; line: number }> = []
  let line = 1
  let start = 1
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < input.length; i += 1) {
    const c = input[i]
    if (c === '\n' || (c === '\r' && input[i + 1] !== '\n')) line += 1
    if (quoted) {
      if (c !== '"') cell += c
      else if (input[i + 1] === '"') { cell += '"'; i += 1 }
      else quoted = false
    } else if (c === '"' && cell === '') quoted = true
    else if (c === delimiter) { row.push(cell); cell = '' }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && input[i + 1] === '\n') { i += 1; line += 1 }
      row.push(cell)
      rows.push({ cells: row, line: start })
      start = line
      row = []
      cell = ''
    } else cell += c
  }
  if (quoted) throw new Error('A quoted field is never closed. Check the file for a stray quotation mark.')
  if (cell !== '' || row.length > 0) { row.push(cell); rows.push({ cells: row, line: start }) }
  return rows
}

export function readTable(fileName: string, text: string): Table {
  const looksJson = /\.(geo)?json$/i.test(fileName) || /^\s*[{[]/.test(text)
  if (looksJson) {
    let data: { type?: string; features?: unknown }
    try { data = JSON.parse(text) } catch { throw new Error('This file is not valid JSON.') }
    if (data?.type !== 'FeatureCollection' || !Array.isArray(data.features)) {
      throw new Error('Expected a GeoJSON FeatureCollection. This file has another shape.')
    }
    const columns = new Set<string>()
    const rows = data.features.map((feature): Row => {
      const f = feature as { type?: unknown; id?: unknown; properties?: Row | null; geometry?: { type?: string; coordinates?: unknown } | null }
      const at = f?.type === 'Feature' && f.geometry?.type === 'Point' ? f.geometry.coordinates : null
      const point = Array.isArray(at) && at.slice(0, 2).every((n) => typeof n === 'number') ? at : []
      const properties = f?.properties ?? {}
      for (const key of Object.keys(properties)) columns.add(key)
      return { ...properties, ...(properties.id === undefined && f?.id !== undefined ? { id: f.id } : {}), $lng: point[0], $lat: point[1] }
    })
    if (rows.some((r) => r.id !== undefined)) columns.add('id')
    return { kind: 'geojson', columns: [...columns, '$lng', '$lat'], rows }
  }
  const filled = parseCsv(text).filter((r) => r.cells.some((value) => value.trim() !== ''))
  const [first, ...body] = filled
  const header = first?.cells
  if (!header || body.length === 0) throw new Error('This file has no data rows.')
  const columns: string[] = []
  header.forEach((h, i) => {
    const name = h.trim().replace(/^\$/, '') || `Column ${i + 1}`
    let unique = name
    for (let n = 2; columns.includes(unique); n += 1) unique = `${name} (${n})`
    columns.push(unique)
  })
  return {
    kind: 'csv', columns,
    // The line in the file, whatever empty lines or line breaks inside quotes come before it.
    origins: body.map(({ line }) => ({ file: '', index: line - 2 })),
    rows: body.map(({ cells }): Row => {
      const row = Object.fromEntries(columns.map((c, i) => [c, cells[i] ?? '']))
      // More values than columns means something shifted, so no value in the row can be trusted.
      // The row keeps its own file's header width: a joined table is wider than any one file.
      if (cells.length > columns.length) { row.$cells = String(cells.length); row.$width = String(columns.length) }
      return row
    }),
  }
}

/** Joins files of one kind, such as one GeoJSON file per brand. */
export function joinTables(files: ReadonlyArray<{ name: string; table: Table }>): Table {
  if (files.length === 1) return files[0].table
  if (new Set(files.map((f) => f.table.kind)).size > 1) throw new Error('Choose files of one kind: all GeoJSON or all CSV.')
  const columns = [...new Set(files.flatMap((f) => f.table.columns))]
  return {
    kind: files[0].table.kind,
    columns,
    rows: files.flatMap((f) => f.table.rows),
    origins: files.flatMap((f) => f.table.rows.map((_, index) => ({ file: f.name, index: f.table.origins?.[index].index ?? index }))),
  }
}

const REGIONS = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' })
/** `PL` becomes `Poland`, so files that use codes and files that use names agree. */
export function countryName(value: string): string {
  if (!/^[A-Za-z]{2}$/.test(value)) return value
  return REGIONS.of(value.toUpperCase() === 'UK' ? 'GB' : value.toUpperCase()) ?? value
}

export function tableMapping(table: Table): Mapping {
  const mapping = guessMapping(table.columns)
  return table.kind === 'geojson' ? { ...mapping, lng: '$lng', lat: '$lat' } : mapping
}

function toNumber(value: unknown): number {
  if (typeof value === 'number') return value
  if (typeof value !== 'string' || value.trim() === '') return NaN
  // `52,2297` is a decimal comma. A coordinate never needs a thousands separator.
  return Number(value.trim().replace(',', '.'))
}

/**
 * The town after the postcode: `ul. Bialska 122, 43-512 Bestwina`. Store lists often have only this.
 * Works where the postcode comes before the town, as in most of continental Europe.
 */
export function cityFromAddress(address: string): string {
  const found = [...address.matchAll(/(?:^|[\s,])(?:\d{2}-\s?\d{3}|\d{3}\s\d{2}|\d{4,6})\s+(\p{L}[^,\d(]*)/gu)]
  return found.at(-1)?.[1].trim() ?? ''
}

export function importTable(table: Table, mapping: Mapping, fallbackDate = ''): ImportResult {
  const places: Place[] = []
  const issues: Issue[] = []
  const seen = new Map<string, { where: string; located: boolean }>()
  // Joined files may name one field differently. A guessed column falls back to its other names.
  const guess = guessMapping(table.columns)
  const sources = Object.fromEntries(FIELDS.map((field) => {
    const chosen = mapping[field]
    if (chosen === undefined) return [field, []]
    const others = chosen === guess[field] ? ALIASES[field].flatMap((alias) => table.columns.filter((c) => plain(c) === alias)) : []
    return [field, [...new Set([chosen, ...others])]]
  })) as Record<Field, string[]>
  // `PL`, `pl` and `Poland`, or `Alfa` and `ALFA`, get the spelling that came first.
  const spellings = { brand: new Map<string, string>(), country: new Map<string, string>() }
  const oneSpelling = (kind: 'brand' | 'country', value: string): string => {
    const key = fold(value)
    if (!spellings[kind].has(key)) spellings[kind].set(key, value)
    return spellings[kind].get(key)!
  }
  const text = (row: Row, field: Field): string => {
    for (const column of sources[field]) {
      const value = Object.hasOwn(row, column) ? row[column] : undefined
      const found = value === undefined || value === null || typeof value === 'object' ? '' : String(value).trim()
      if (found) return found
    }
    return ''
  }
  // Rows that name their city but have no position. They are placed once every other row is known.
  const homeless: Array<{ place: Place; issue: Issue }> = []

  table.rows.forEach((row, index) => {
    // The number a person sees: the header is line 1 of a CSV, a feature counts from 1.
    const origin = table.origins?.[index]
    const line = (origin?.index ?? index) + (table.kind === 'csv' ? 2 : 1)
    const file = origin?.file ?? ''
    let id = text(row, 'id')
    const report = (level: Issue['level'], message: string) => issues.push({ level, file, row: line, id, message })

    if (row.$cells !== undefined) {
      report('error', `${row.$cells} values for ${row.$width} columns. A decimal comma in a comma-separated file does this: use points, or semicolons between columns.`)
      return
    }
    const brand = oneSpelling('brand', text(row, 'brand'))
    // Joined CSV files may name the coordinate columns differently, so they read like any other
    // field. GeoJSON rows always carry their position in $lng/$lat, whatever the properties say.
    const coordinate = (field: 'lng' | 'lat'): number =>
      toNumber(table.kind === 'geojson' ? (mapping[field] === undefined ? undefined : row[mapping[field]]) : text(row, field))
    const lng = coordinate('lng')
    const lat = coordinate('lat')
    if (!brand) { report('error', 'No brand.'); return }
    const located = Number.isFinite(lng) && Number.isFinite(lat)
    const address = text(row, 'address')
    const stated = text(row, 'city')
    const city = stated || cityFromAddress(address)
    if (!located && !city) { report('error', 'No usable coordinates.'); return }
    if (Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      const swapped = Math.abs(lat) <= 180 && Math.abs(lng) <= 90
      report('error', `Coordinates out of range (longitude ${lng}, latitude ${lat}).${swapped ? ' They may be swapped.' : ''}`)
      return
    }
    const name = text(row, 'name') || [brand, city].filter(Boolean).join(' ')
    if (!id) {
      id = `auto:${[brand, name, city, ...(located ? [lng.toFixed(4), lat.toFixed(4)] : [address])].join('|').toLowerCase()}`
      report('warning', 'No ID. One was made from the brand, name and position.')
    }
    const where = `row ${line}${file && ` of ${file}`}`
    const used = seen.get(id)
    if (used !== undefined) {
      const earlier = homeless.findIndex((h) => h.place.id === id)
      if (located && earlier >= 0) {
        // The row with coordinates wins; the earlier row without them is dropped and reported.
        const [dropped] = homeless.splice(earlier, 1)
        Object.assign(dropped.issue, { level: 'error', message: `This ID is used in ${where}, which has coordinates.` })
      } else {
        report('error', `This ID is already used in ${used.where}.`)
        return
      }
    }
    seen.set(id, { where, located })

    if (lng === 0 && lat === 0) report('warning', 'The point is at 0, 0. It may be a missing value.')
    if (city && !stated) report('warning', 'No city. It was read from the address.')
    if (!city) report('warning', 'No city. The place is on the map but left out of city analysis.')
    const given = text(row, 'precision').toLowerCase()
    const known = (PRECISIONS as readonly string[]).includes(given)
    if (given && !known) report('warning', `Unknown precision "${given}". Treated as city level.`)
    const place: Place = {
      id, brand, name, city, address,
      ...(text(row, 'streetName') && { streetName: text(row, 'streetName') }),
      country: oneSpelling('country', countryName(text(row, 'country'))),
      precision: known ? given as Precision : given ? 'city' : 'address',
      source: text(row, 'source'),
      capturedAt: text(row, 'capturedAt') || fallbackDate,
      at: [lng, lat],
    }
    if (located) places.push(place)
    else {
      report('warning', 'No coordinates. Placed in the middle of its city.')
      homeless.push({ place, issue: issues[issues.length - 1] })
    }
  })

  const byCity = new Map<string, LngLat[]>()
  for (const place of places) {
    if (!place.city) continue
    const points = byCity.get(cityKey(place))
    if (points) points.push(place.at)
    else byCity.set(cityKey(place), [place.at])
  }
  for (const { place, issue } of homeless) {
    const at = middleOf(byCity.get(cityKey(place)) ?? [])
    if (at) places.push({ ...place, at, precision: 'city' })
    else Object.assign(issue, { level: 'error', message: 'No usable coordinates, and no other place shows where its city is.' })
  }
  return { places, issues, total: table.rows.length }
}

/** The middle of a city, or null when its name is used in several areas and the right one is unclear. */
function middleOf(points: readonly LngLat[]): LngLat | null {
  if (points.length === 0) return null
  const median = (axis: 0 | 1) => points.map((p) => p[axis]).sort((a, b) => a - b)[points.length >> 1]
  const middle: LngLat = [median(0), median(1)]
  const near = points.filter((p) => distanceKm(p, middle) <= CITY_SPAN_KM)
  return near.length >= points.length * 0.8 ? centre(near) : null
}

/** One line per kind of problem, most frequent first. */
export function summarise(issues: readonly Issue[]): Array<{ level: Issue['level']; message: string; count: number }> {
  const kinds = new Map<string, { level: Issue['level']; message: string; count: number }>()
  for (const { level, message } of issues) {
    const kind = message.replace(/ in row .*$/, '.').replace(/\s*\([^)]*\)/, '').replace(/ "[^"]*"/, '')
    const entry = kinds.get(level + kind)
    if (entry) entry.count += 1
    else kinds.set(level + kind, { level, message: kind, count: 1 })
  }
  return [...kinds.values()].sort((a, b) => a.level.localeCompare(b.level) || b.count - a.count)
}

export function toGeoJson(places: readonly Place[]): string {
  return JSON.stringify({
    type: 'FeatureCollection',
    features: places.map(({ at, ...properties }) => ({ type: 'Feature', properties, geometry: { type: 'Point', coordinates: at } })),
  })
}

/** A cell that starts like a formula is quoted out, so a spreadsheet shows it as text. */
export function toCsv(rows: ReadonlyArray<ReadonlyArray<string | number>>): string {
  return rows.map((row) => row.map((value) => {
    const cell = typeof value === 'string' && /^[=+\-@\t\r]/.test(value) ? `'${value}` : String(value)
    return /[",\r\n]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell
  }).join(',')).join('\r\n')
}
