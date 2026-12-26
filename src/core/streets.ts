/**
 * Streets: places that stand close together, with at least three brands among them.
 *
 * Luxury brands do not choose a city so much as an address. In the watch data this project
 * began with, three shops in four have another brand within 250 m. A city average hides that.
 *
 * A street here is a chain of places, each within 150 m of the next. A mall counts as one.
 * The name comes from the addresses, so it is only as good as they are.
 */
import type { City } from './cities.ts'
import { fold } from './cities.ts'
import { centre, distanceKm, isApproximate } from './geo.ts'
import type { LngLat, Place } from './types.ts'

export const STREET_GAP_KM = 0.15
export const STREET_BRANDS = 3

export function buildStreets(places: readonly Place[]): City[] {
  const exact = places.filter((p) => !isApproximate(p))
  const parent = exact.map((_, i) => i)
  const root = (i: number): number => {
    let r = i
    while (parent[r] !== r) r = parent[r]
    while (parent[i] !== r) [parent[i], i] = [r, parent[i]]
    return r
  }
  // Sorted by latitude, a place only has to look at those just above it.
  const order = exact.map((_, i) => i).sort((a, b) => exact[a].at[1] - exact[b].at[1])
  const reach = (STREET_GAP_KM / 111) * 1.01
  for (let i = 0; i < order.length; i += 1) {
    for (let j = i + 1; j < order.length && exact[order[j]].at[1] - exact[order[i]].at[1] <= reach; j += 1) {
      if (distanceKm(exact[order[i]].at, exact[order[j]].at) <= STREET_GAP_KM) parent[root(order[i])] = root(order[j])
    }
  }
  const groups = new Map<number, Place[]>()
  exact.forEach((place, i) => {
    const group = groups.get(root(i))
    if (group) group.push(place)
    else groups.set(root(i), [place])
  })
  const streets: City[] = []
  for (const members of groups.values()) {
    const counts = new Map<string, number>()
    for (const { brand } of members) counts.set(brand, (counts.get(brand) ?? 0) + 1)
    if (counts.size < STREET_BRANDS) continue
    const town = mostCommon(members.map((p) => p.city)) ?? ''
    streets.push({
      key: `street|${members.map((p) => p.id).sort()[0]}`,
      label: streetName(members, town) ?? (town || 'Unnamed street'),
      town, country: mostCommon(members.map((p) => p.country)) ?? '',
      at: centre(members.map((p) => p.at)), places: members, counts,
    })
  }
  return streets
}

function mostCommon(values: readonly string[]): string | null {
  const tally = new Map<string, { value: string; n: number }>()
  for (const value of values) {
    if (!value) continue
    const entry = tally.get(fold(value)) ?? { value, n: 0 }
    entry.n += 1
    tally.set(fold(value), entry)
  }
  return [...tally.values()].sort((a, b) => b.n - a.n)[0]?.value ?? null
}

/** Words that say where in a building a shop is, not which street it is on. */
const INSIDE = /^(shops?|units?|level|floor|ground|lower|upper|lot|suite|ste|store|room|booth|space|local|locale|kiosk|boutique|building|bldg|tower|block|no|nr|n|f|g f|gf|fl|b|l|km)$/i

/** `5th` belongs to a street name, `12` or `B2` does not. */
const ORDINAL = /^\d+(st|nd|rd|th)$/i
/** A name made only of such words points nowhere. */
const VAGUE = /^(the|mall|shopping|cent(re|er)|street|st|road|rd|avenue|ave|av|calle|boulevard|blvd|north|south|east|west|ne|nw|se|sw|northeast|northwest|southeast|southwest)\.?$/i

/** The name given in the data, or else the street or mall that most addresses in the group mention. */
export function streetName(places: readonly Place[], town: string): string | null {
  const given = mostCommon(places.map((p) => p.streetName ?? ''))
  if (given) return given
  const skip = new Set([fold(town), ...places.map((p) => fold(p.country)), ''])
  const names: string[] = []
  for (const { address } of places) {
    const parts = new Map<string, string>()
    for (const part of address.split(/[,;|()\n]|\s[-–]\s/)) {
      const words = part.trim().split(/\s+/).filter((w) => /\p{L}/u.test(w) && (!/\d/.test(w) || ORDINAL.test(w)))
      while (words.length && INSIDE.test(words[0].replace(/[.:#]/g, ''))) words.shift()
      while (words.length && INSIDE.test(words[words.length - 1].replace(/[.:#]/g, ''))) words.pop()
      const name = words.join(' ').replace(/^[^\p{L}\d]+|[^\p{L}\d.]+$/gu, '')
      if (name.length >= 4 && !skip.has(fold(name)) && !name.split(' ').every((w) => VAGUE.test(w))) parts.set(fold(name), name)
    }
    names.push(...parts.values())
  }
  const name = mostCommon(names)
  // Some lists shout. A name with small letters somewhere is left alone.
  return name && !/\p{Ll}/u.test(name) ? name.toLowerCase().replace(/(^|[^\p{L}\d'’])(\p{L})/gu, (all) => all.toUpperCase()) : name
}

/** Shops of another list on this street, at most one per brand: the one nearest to a place on it. */
export function alongside(places: readonly Place[], others: readonly Place[]): Place[] {
  const nearest = new Map<string, { place: Place; km: number }>()
  for (const place of others) {
    const km = Math.min(...places.map((p) => distanceKm(p.at, place.at)))
    if (km <= STREET_GAP_KM && km < (nearest.get(place.brand)?.km ?? Infinity)) nearest.set(place.brand, { place, km })
  }
  return [...nearest.values()].map((n) => n.place).sort((a, b) => a.brand.localeCompare(b.brand))
}

/** Stops of a walk too close to draw apart share one symbol, such as 4-5. */
export function groupStops(order: readonly Place[], apartKm = 0.025): Array<{ label: string; places: Place[] }> {
  const groups: Array<{ first: number; places: Place[] }> = []
  order.forEach((place, i) => {
    const group = groups.at(-1)
    if (group && distanceKm(group.places[0].at, place.at) < apartKm) group.places.push(place)
    else groups.push({ first: i + 1, places: [place] })
  })
  return groups.map(({ first, places }) => ({ label: places.length > 1 ? `${first}-${first + places.length - 1}` : String(first), places }))
}

/** A short round of the places in visiting order. Straight lines, so a real walk is longer. */
export function walk(places: readonly Place[]): { order: Place[]; km: number } {
  if (places.length < 2) return { order: [...places], km: 0 }
  const points = places.map((p) => p.at)
  const d = points.map((a) => points.map((b) => distanceKm(a, b)))
  const length = (path: number[]) => path.slice(1).reduce((sum, p, i) => sum + d[path[i]][p], 0)
  let best: number[] = []
  let bestKm = Infinity
  // Starting points beyond a few dozen add time and next to nothing else.
  for (let start = 0; start < Math.min(points.length, 40); start += 1) {
    const left = new Set(points.map((_, i) => i))
    left.delete(start)
    const path = [start]
    while (left.size) {
      const here = path[path.length - 1]
      let next = -1
      for (const c of left) if (next < 0 || d[here][c] < d[here][next]) next = c
      left.delete(next)
      path.push(next)
    }
    // 2-opt: turn a stretch around whenever that shortens the walk.
    for (let improved = points.length <= 60; improved;) {
      improved = false
      for (let i = 0; i < path.length - 1; i += 1) for (let j = i + 1; j < path.length; j += 1) {
        const before = (i ? d[path[i - 1]][path[i]] : 0) + (j < path.length - 1 ? d[path[j]][path[j + 1]] : 0)
        const after = (i ? d[path[i - 1]][path[j]] : 0) + (j < path.length - 1 ? d[path[i]][path[j + 1]] : 0)
        if (after < before - 1e-9) { path.splice(i, j - i + 1, ...path.slice(i, j + 1).reverse()); improved = true }
      }
    }
    const km = length(path)
    if (km < bestKm - 1e-9) { best = path; bestKm = km }
  }
  return { order: best.map((i) => places[i]), km: bestKm }
}

const xml = (text: string) => text.replace(/[<>&"']/g, (c) => `&#${c.charCodeAt(0)};`).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')

/** Does the folded needle appear in the street's label, town, country, or the name or address of any place in it? */
export function streetMatches(street: City, needle: string): boolean {
  const wanted = fold(needle)
  if (!wanted) return false
  const inText = (text: string) => fold(text).includes(wanted)
  return inText(street.label) || inText(street.town ?? '') || inText(street.country)
    || street.places.some((place) => inText(place.name) || inText(place.address))
}

/** GPX 1.1 wants plain decimal degrees: six places at most, no exponents, and 180 as -180. */
const decimal = (value: number): string => {
  const text = value.toFixed(6).replace(/\.?0+$/, '')
  return text === '-0' ? '0' : text
}

/** A route that phone map apps can open. */
export function toGpx(name: string, order: readonly Place[]): string {
  const point = ([lng, lat]: LngLat) => `lat="${decimal(lat)}" lon="${decimal(lng === 180 ? -180 : lng)}"`
  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Dial Stroll" xmlns="http://www.topografix.com/GPX/1/1">
<rte><name>${xml(name)}</name>
${order.map((p) => `<rtept ${point(p.at)}><name>${xml(p.name)}</name><desc>${xml(p.address)}</desc></rtept>`).join('\n')}
</rte>
</gpx>
`
}
