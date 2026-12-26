import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { buildAffinity, closestBrand, orderBySimilarity, similarity } from './affinity.ts'
import { compareSnapshots } from './changes.ts'
import { buildCities, cityKey, fold, type City } from './cities.ts'
import { alignSpelling, formatsOfOneChain, renameBrands } from './brands.ts'
import { assignPositions, MAX_POSITIONS, monogram } from './dial.ts'
import { bounds, centre, circleRing, distanceKm } from './geo.ts'
import { cityFromAddress, countryName, importTable, joinTables, parseCsv, readTable, summarise, tableMapping, toCsv, toGeoJson } from './importer.ts'
import { reportSite } from './scenario.ts'
import { alongside, buildStreets, groupStops, streetMatches, streetName, toGpx, walk } from './streets.ts'
import type { Place } from './types.ts'
import { auc, findWhitespace, testRanking } from './whitespace.ts'
import { buildFeature, escapeRegExp } from './watchdata.ts'

let next = 0
const place = (brand: string, city: string, extra: Partial<Place> = {}): Place => ({
  id: `p${next++}`, brand, city, name: `${brand} ${city}`, country: 'X', address: '', precision: 'address', source: '', capturedAt: '', at: [0, 0], ...extra,
})
const near = (a: number, b: number, tolerance: number) => assert.ok(Math.abs(a - b) <= tolerance, `${a} is not within ${tolerance} of ${b}`)

test('distance: Warsaw to Paris, and across the antimeridian', () => {
  near(distanceKm([21.0122, 52.2297], [2.3522, 48.8566]), 1367, 5)
  near(distanceKm([179.9, 0], [-179.9, 0]), 22.24, 0.05)
  assert.equal(distanceKm([5, 5], [5, 5]), 0)
})
test('centre and bounds stay at the antimeridian', () => {
  near(Math.abs(centre([[179, 0], [-179, 0]])[0]), 180, 1e-6)
  assert.deepEqual(bounds([[179, 1], [-179, -1]]), [[179, -1], [181, 1]])
  assert.deepEqual(bounds([[-120, 0], [100, 5]]), [[100, 0], [240, 5]])
  assert.equal(bounds([]), null)
})
test('circle: every vertex lies on the radius', () => {
  for (const vertex of circleRing([179.99, 60], 10)) near(distanceKm([179.99, 60], vertex), 10, 1e-6)
})
test('city names fold case, accents and qualifiers', () => {
  for (const city of ['MILANO', 'Milano (MI)', ' milano ']) assert.equal(cityKey({ city, country: 'Italy' }), 'italy|milano')
  assert.notEqual(cityKey({ city: 'X', country: 'Korea (North)' }), cityKey({ city: 'X', country: 'Korea (South)' }))
  assert.equal(fold('Łódź'), 'lodz')
  assert.equal(fold('東京'), '東京')
  const cities = buildCities([place('A', 'Zürich'), place('B', 'ZURICH'), place('A', '')])
  assert.equal(cities.length, 1)
  assert.equal(cities[0].counts.size, 2)
})
test('same city name in two countries is two cities', () => {
  assert.equal(buildCities([place('A', 'Valencia', { country: 'Spain' }), place('A', 'Valencia', { country: 'Venezuela' })]).length, 2)
})

const onStreet = (brand: string, metres: number, extra: Partial<Place> = {}) => place(brand, 'Town', { at: [metres / 111_320, 0], address: `${metres} Crown Street`, ...extra })
test('a street is a chain of places with at least three brands', () => {
  const [street, ...others] = buildStreets([
    onStreet('A', 0), onStreet('B', 140), onStreet('C', 280), onStreet('A', 500),
    onStreet('A', 5000), onStreet('B', 5100), onStreet('B', 5200), onStreet('D', 150, { precision: 'city' }),
  ])
  assert.equal(others.length, 0)
  assert.deepEqual([street.label, street.town, street.places.length, street.counts.size], ['Crown Street', 'Town', 3, 3])
})
test('streets do not depend on the order of the file', () => {
  const places = Array.from({ length: 60 }, (_, i) => onStreet('ABCD'[i % 4], (i * 7919) % 6000))
  const shape = (list: Place[]) => buildStreets(list).map((s) => [s.key, s.places.length]).sort()
  assert.deepEqual(shape(places), shape(places.toReversed()))
})
test('street names skip unit numbers, floors, the town and the country', () => {
  const name = (...addresses: string[]) => streetName(addresses.map((address) => place('A', 'Milan', { address, country: 'Italy' })), 'Milan')
  assert.equal(name('Via Montenapoleone 24', 'via montenapoleone, 8, Milan', 'Via Verri 1'), 'Via Montenapoleone')
  assert.equal(name('Shop B2M-211, 2 Bayfront Avenue', 'Unit 4, Level 2, Bayfront Avenue'), 'Bayfront Avenue')
  assert.equal(name('Ground Floor, Milan, Italy', '12'), null)
})
test('the walk visits each place once and is as short as it can be on a line', () => {
  const shops = [300, 0, 200, 100, 400].map((m) => onStreet('A', m))
  const { order, km } = walk(shops)
  assert.equal(new Set(order).size, 5)
  near(km, 0.4, 0.001)
  assert.deepEqual(walk([]), { order: [], km: 0 })
})
test('streetMatches folds accents and looks at label, town, country, shop names and addresses', () => {
  const base: City = { key: 'street|1', label: 'Rue du Rhône', town: 'Lausanne', country: 'Switzerland', at: [6.15, 46.2], places: [], counts: new Map() }
  assert.equal(streetMatches(base, 'Rue du Rhone'), true, 'label')
  assert.equal(streetMatches(base, 'lausanne'), true, 'town')
  assert.equal(streetMatches(base, 'switzerland'), true, 'country')
  assert.equal(streetMatches({ ...base, places: [place('A', 'X', { name: 'Genève Watches' })] }, 'geneve'), true, 'shop name')
  assert.equal(streetMatches({ ...base, places: [place('A', 'X', { address: '1 Quai de Genève' })] }, 'geneve'), true, 'address')
  assert.equal(streetMatches(base, 'zurich'), false)
  assert.equal(streetMatches(base, ''), false)
})
test('GPX escapes names', () => {
  assert.match(toGpx('A & B', [onStreet('<x>', 0)]), /<name>A &#38; B<\/name>[\s\S]*&#60;x&#62;/)
})
test('GPX writes plain decimals and turns longitude 180 into -180', () => {
  const gpx = toGpx('walk', [
    onStreet('A', 0, { at: [180, 0] }),
    onStreet('B', 0, { at: [1e-7, 52.2297] }),
    onStreet('C', 0, { at: [21.0122004, -0.0000004] }),
  ])
  assert.match(gpx, /lat="0" lon="-180"/)
  assert.match(gpx, /lat="52.2297" lon="0"/)
  assert.match(gpx, /lat="0" lon="21.0122"/)
  assert.doesNotMatch(gpx, /\d[eE][+-]\d/)
  assert.match(gpx, /<rtept /)
})
test('a street gap is marked when the brand is somewhere in that city', () => {
  const places = [onStreet('A', 0), onStreet('B', 50), onStreet('C', 100), onStreet('F', 0, { precision: 'city' })]
  assert.deepEqual(findWhitespace(buildStreets(places), 'F', 1, places).map((c) => c.unsure), [true])
  assert.deepEqual(findWhitespace(buildStreets(places), 'G', 1, places).map((c) => c.unsure), [false])
})

test('affinity is the shared share of cities', () => {
  const cities = buildCities([place('A', '1'), place('B', '1'), place('A', '2'), place('B', '3'), place('C', '3')])
  const affinity = buildAffinity(cities, ['A', 'B', 'C'])
  near(similarity(affinity, 0, 1), 1 / 3, 1e-9)
  near(similarity(affinity, 1, 2), 1 / 2, 1e-9)
  assert.equal(similarity(affinity, 0, 2), 0)
  assert.deepEqual(orderBySimilarity(affinity, 2).toSorted(), [0, 1, 2])
})

test('white space lists cities without the brand, most competing brands first', () => {
  const cities = buildCities([place('F', 'Home'), place('A', 'Home'), place('A', 'Big'), place('B', 'Big'), place('C', 'Big'), place('A', 'Small'), place('A', 'Small'), place('A', 'Tiny')])
  assert.deepEqual(findWhitespace(cities, 'F', 1).map((c) => [c.city.label, c.competingBrands, c.competitors]), [['Big', 3, 3], ['Small', 1, 2], ['Tiny', 1, 1]])
  assert.deepEqual(findWhitespace(cities, 'F', 2).map((c) => c.city.label), ['Big'])
})
test('AUC: perfect, reversed, tied', () => {
  assert.equal(auc([2, 3], [0, 1]), 1)
  assert.equal(auc([0], [1]), 0)
  assert.equal(auc([1, 1], [1]), 0.5)
})
test('AUC equals a count over every pair', () => {
  const values = (n: number, k: number) => Array.from({ length: n }, (_, i) => (i * k) % 7)
  const [p, n] = [values(40, 3), values(55, 5).map((v) => v - 1)]
  let wins = 0
  for (const a of p) for (const b of n) wins += a > b ? 1 : a === b ? 0.5 : 0
  near(auc(p, n), wins / (p.length * n.length), 1e-12)
})
test('the ranking test: followers score high, cities that look alike score 0.5', () => {
  const rest = Array.from({ length: 10 }, (_, i) => place('A', `small${i}`))
  const alike = Array.from({ length: 10 }, (_, i) => [place('A', `x${i}`), place('F', `x${i}`)]).flat()
  const follower = Array.from({ length: 10 }, (_, i) => ['A', 'B', 'F'].map((b) => place(b, `x${i}`))).flat()
  assert.equal(testRanking(buildCities([...rest, ...alike]), 'F')!.auc, 0.5)
  assert.equal(testRanking(buildCities([...rest, ...alike]), 'F')!.allTied, true)
  assert.equal(testRanking(buildCities([...rest, ...follower]), 'F')!.auc, 1)
  assert.equal(testRanking(buildCities([...rest, ...follower]), 'F')!.allTied, false)
  assert.deepEqual(testRanking(buildCities([...rest, ...follower, place('F', 'alone')]), 'F'), { present: 10, absent: 10, auc: 1, allTied: false })
})
test('the ranking test flags allTied only when every compared pair ties', () => {
  const city = (key: string, counts: Record<string, number>): City =>
    ({ key, label: key, country: 'X', at: [0, 0], places: [], counts: new Map(Object.entries(counts)) })
  const tied = [
    ...Array.from({ length: 8 }, (_, i) => city(`p${i}`, { F: 1, A: 1 })),
    ...Array.from({ length: 8 }, (_, i) => city(`a${i}`, { A: 1 })),
  ]
  assert.deepEqual(testRanking(tied, 'F'), { present: 8, absent: 8, auc: 0.5, allTied: true })
  // Half the pairs win and half lose, so 0.5 again, but not every pair ties.
  const mixed = [
    ...Array.from({ length: 8 }, (_, i) => city(`p${i}`, { F: 1, A: 1 })),
    ...Array.from({ length: 8 }, (_, i) => city(`q${i}`, { F: 1, A: 1, B: 1, C: 1 })),
    ...Array.from({ length: 16 }, (_, i) => city(`a${i}`, { A: 1, B: 1 })),
  ]
  const result = testRanking(mixed, 'F')!
  assert.equal(result.auc, 0.5)
  assert.equal(result.allTied, false)
})
test('the closest brand is found however few cities it has', () => {
  const affinity = buildAffinity(buildCities([place('A', 'x'), place('Z', 'x'), ...['y', 't'].flatMap((c) => [place('B', c), place('C', c)])]), ['A', 'B', 'C', 'Z'])
  assert.equal(closestBrand(affinity, 'A'), 'Z')
  assert.equal(closestBrand(buildAffinity([], ['A']), 'A'), null)
})
test('the closest brand is null for an unknown brand and when no brand overlaps', () => {
  const apart = buildAffinity(buildCities([place('A', '1'), place('B', '2')]), ['A', 'B'])
  assert.equal(closestBrand(apart, 'A'), null)
  assert.equal(closestBrand(apart, 'Nope'), null)
  const together = buildAffinity(buildCities([place('A', '1'), place('B', '1'), place('C', '2')]), ['A', 'B', 'C'])
  assert.equal(closestBrand(together, 'A'), 'B')
  assert.equal(closestBrand(together, 'Nope'), null)
})
test('snapshots with another spelling are compared as one', () => {
  const now = [place('Alfa', 'c', { country: 'Poland' })]
  assert.deepEqual(alignSpelling([place('ALFA', 'c', { country: 'POLAND' })], now).map((p) => [p.brand, p.country]), [['Alfa', 'Poland']])
})
test('the ranking test stays silent on small data', () => {
  assert.equal(testRanking(buildCities([place('A', '1'), place('B', '1')]), 'A'), null)
})

test('a site counts exact competitors and keeps city-level points apart', () => {
  const places = [
    place('Focus', 'c', { at: [0.05, 0] }), place('Rival', 'c', { at: [0.01, 0] }), place('Rival', 'c', { at: [0.02, 0] }),
    place('Other', 'c', { at: [0, 0], precision: 'city' }), place('Rival', 'c', { at: [1, 0] }),
  ]
  const report = reportSite([0, 0], 3, 'Focus', places, buildCities(places))
  assert.equal(report.competitors.length, 2)
  assert.equal(report.approximate, 1)
  assert.equal(report.own.length, 0)
  near(report.nearestOwn!.km, 5.56, 0.01)
  assert.deepEqual(report.brands.map((b) => [b.brand, b.count]), [['Rival', 2]])
})

test('snapshots: added, removed, moved, and jitter ignored', () => {
  const before = [place('A', 'c', { id: 'stay' }), place('A', 'c', { id: 'gone' }), place('B', 'c', { id: 'shift' }), place('B', 'c', { id: 'vague', precision: 'city' })]
  const after = [place('A', 'c', { id: 'stay', at: [0.0005, 0] }), place('A', 'c', { id: 'new', at: [5, 0] }), place('B', 'c', { id: 'shift', at: [0.01, 0] }), place('B', 'c', { id: 'vague', at: [1, 0] })]
  const report = compareSnapshots(before, after)
  assert.deepEqual(report.changes.map((c) => `${c.kind}:${c.place.id}`).toSorted(), ['closed:gone', 'moved:shift', 'opened:new'])
  assert.equal(report.matched, 0.75)
})

test('new ids for the same shops are not closures', () => {
  const before = Array.from({ length: 10 }, (_, i) => place('A', 'c', { id: `old${i}`, at: [i, 50] }))
  const after = Array.from({ length: 10 }, (_, i) => place('A', 'c', { id: `new${i}`, at: [i + 0.0005, 50] }))
  const report = compareSnapshots(before, [...after, place('A', 'c', { id: 'real', at: [30, 50] }), place('B', 'c', { id: 'other', at: [0, 50] })])
  assert.deepEqual(report.changes.map((c) => `${c.kind}:${c.place.id}`), ['opened:real', 'opened:other'])
  assert.equal(report.byPosition, 10)
  assert.equal(report.matched, 1)
  assert.deepEqual(compareSnapshots(before, after.slice(0, 2)).doubtful, ['A'])
})
test('a shop that changes brand leaves one network and joins another', () => {
  const report = compareSnapshots([place('A', 'c', { id: '1' })], [place('B', 'c', { id: '1' })])
  assert.deepEqual(report.brands.map((b) => [b.brand, b.net]), [['B', 1], ['A', -1]])
})
test('bounds copes with a very large file', () => {
  assert.deepEqual(bounds(Array.from({ length: 250_000 }, () => [1, 2] as [number, number])), [[1, 2], [1, 2]])
})
test('dial positions are alphabetical, stable and capped', () => {
  assert.deepEqual([...assignPositions(new Map([['B', 9], ['A', 1]]), 'A').slots], [['A', 0], ['B', 1]])
  const many = assignPositions(new Map(Array.from({ length: 40 }, (_, i) => [`b${i}`, i])), 'b0')
  assert.equal(many.size, MAX_POSITIONS)
  assert.equal(many.slots.size, 40)
  assert.deepEqual([...many.slots].filter(([, s]) => s === many.slots.get('b0')).map(([b]) => b), ['b0'])
  assert.ok([...many.slots.values()].every((s) => s >= 0 && s < MAX_POSITIONS))
  assert.equal(monogram('Isolde Vey'), 'Iv')
  assert.equal(monogram('|,'), '?')
})

test('CSV: quotes, semicolons, line breaks and a byte order mark', () => {
  assert.deepEqual(parseCsv('\uFEFFa;b\r\n"x;1";"say ""hi""\nthere"\r\n'), [{ cells: ['a', 'b'], line: 1 }, { cells: ['x;1', 'say "hi"\nthere'], line: 2 }])
  assert.throws(() => parseCsv('a,b\n"open,1'), /never closed/)
})
const read = (name: string, text: string) => { const table = readTable(name, text); return importTable(table, tableMapping(table)) }
test('a Polish spreadsheet export loads as it is', () => {
  const { places, issues } = read('sklepy.csv', 'identyfikator;marka;miasto;kraj;szerokość;długość\n1;Alfa;Łódź;Polska;51,7592;19,4560\n')
  assert.deepEqual(issues, [])
  assert.deepEqual(places[0].at, [19.456, 51.7592])
})
test('bad rows are left out, each with its reason', () => {
  const { places, issues, total } = read('x.csv', [
    'id,brand,city,lng,lat', '1,A,Rome,12.5,41.9', '1,B,Rome,12.5,41.9', '2,A,Oslo,,41.9', '3,,Rome,12.5,41.9', '4,A,Warsaw,52.2,121.0', ',C,Rome,12.5,41.9',
  ].join('\n'))
  assert.equal(total, 6)
  assert.deepEqual(places.map((p) => p.brand), ['A', 'C'])
  assert.deepEqual(issues.map((i) => [i.level, i.row]), [['error', 3], ['error', 4], ['error', 5], ['error', 6], ['warning', 7]])
  assert.match(issues[0].message, /row 2/)
  assert.match(issues[3].message, /may be swapped/)
})
test('a decimal comma that shifts the columns is caught, and repeated headers stay apart', () => {
  const { places, issues } = read('x.csv', 'id,brand,city,lng,lat\n1,A,Warsaw,21,01,52,22\n2,A,Warsaw,21.01,52.22')
  assert.deepEqual(places.map((p) => p.id), ['2'])
  assert.match(issues[0].message, /7 values for 5 columns/)
  assert.equal(read('x.csv', 'id,brand,lng,lat,city\n1,A,21,5,52,').places.length, 0)
  assert.deepEqual(readTable('x.csv', 'brand,brand,lng,lat\nA,B,1,1').columns, ['brand', 'brand (2)', 'lng', 'lat'])
})
test('one country and one brand per spelling, whatever the row order', () => {
  const { places } = read('x.csv', 'id,brand,city,country,lng,lat\n1,Alfa,X,pl,1,1\n2,ALFA,X,Poland,1,1\n3,Beta,X,PL,1,1')
  assert.deepEqual(places.map((p) => [p.brand, p.country]), [['Alfa', 'Poland'], ['Alfa', 'Poland'], ['Beta', 'Poland']])
})
test('row numbers match the file when it has empty lines', () => {
  assert.equal(read('x.csv', 'id,brand,lng,lat,city\n1,A,1,2,"Two\nLines"\n2,B,x,95,').issues.at(-1)!.row, 4)
  assert.equal(read('x.csv', 'id,brand,lng,lat\r\n1,A,1,2\r\n2,B,x,95').issues.at(-1)!.row, 3)
  assert.equal(read('x.csv', 'id,brand,lng,lat\n\n1,A,NaN,1').issues[0].row, 3)
})
test('inherited properties and malformed features are not data', () => {
  const table = readTable('x.geojson', '{"type":"FeatureCollection","features":[{"type":"Feature","properties":{},"geometry":{"type":"Point","coordinates":[1,1]}}]}')
  assert.equal(importTable(table, { brand: 'constructor', lng: '$lng', lat: '$lat' }).issues[0].message, 'No brand.')
  for (const feature of ['{"type":"wrong","properties":{"brand":"A"},"geometry":{"type":"Point","coordinates":[1,1]}}', '{"type":"Feature","properties":{"brand":"A"},"geometry":{"type":"Point","coordinates":["1","1"]}}', 'null']) {
    assert.equal(read('x.geojson', `{"type":"FeatureCollection","features":[${feature}]}`).places.length, 0)
  }
})
test('the town is read from a continental address', () => {
  for (const [address, town] of [['ul. Bialska 122, 43-512 Bestwina', 'Bestwina'], ['ul. Kępińska 18, 63- 640 Bralin', 'Bralin'], ['ul. Rolna 1, 87-865 Izbica Kujawska, Polska', 'Izbica Kujawska'],
    ['Hauptstr. 5, 10115 Berlin', 'Berlin'], ['Nádražní 1, 110 00 Praha', 'Praha'], ['1 Maja 8', ''], ['Sarnowa ul. Kurpińskiego 17', ''], ['', '']]) assert.equal(cityFromAddress(address), town)
})
test('a shop without coordinates goes to the middle of its city, if that is clear', () => {
  const rows = ['id,brand,city,lng,lat', '1,A,Rome,12.4,41.9', '2,A,Rome,12.6,41.9', '3,B,Rome,,', '4,B,Nowhere,,', '5,A,Twin,1,1', '6,A,Twin,20,20', '7,B,Twin,,']
  const { places, issues } = read('x.csv', rows.join('\n'))
  const third = places.find((p) => p.id === '3')!
  near(third.at[0], 12.5, 0.001)
  assert.equal(third.precision, 'city')
  assert.deepEqual(issues.filter((i) => i.level === 'error').map((i) => i.id), ['4', '7'])
})
test('joined files may name a field differently', () => {
  const file = (name: string, column: string) => ({ name, table: readTable(name, `brand,${column},lng,lat\nA,Rome,1,1`) })
  const table = joinTables([file('a.csv', 'city'), file('b.csv', 'town')])
  assert.deepEqual(importTable(table, tableMapping(table)).places.map((p) => p.city), ['Rome'])
  const apart = joinTables([file('a.csv', 'city'), { name: 'b.csv', table: readTable('b.csv', 'brand,town,lng,lat\nB,Rome,1,1') }])
  assert.deepEqual(importTable(apart, tableMapping(apart)).places.map((p) => p.city), ['Rome', 'Rome'])
})
test('joined files keep their own names for the coordinate columns', () => {
  const file = (name: string, head: string, row: string) => ({ name, table: readTable(name, `${head}\n${row}`) })
  const table = joinTables([
    file('a.csv', 'id,brand,city,lng,lat', '1,A,Rome,1,2'),
    file('b.csv', 'id,brand,city,longitude,latitude', '2,B,Oslo,3,4'),
  ])
  const { places, issues } = importTable(table, tableMapping(table))
  assert.deepEqual(issues, [])
  assert.deepEqual(places.map((p) => [p.id, p.at]), [['1', [1, 2]], ['2', [3, 4]]])
  // A manual mapping that names the first file's columns still reads the second file's aliases.
  const manual = importTable(table, { id: 'id', brand: 'brand', city: 'city', lng: 'lng', lat: 'lat' })
  assert.deepEqual(manual.places.map((p) => p.at), [[1, 2], [3, 4]])
})
test('a manual mapping names the one column to read', () => {
  const table = readTable('x.csv', 'id,brand,city,lng,lat,longitude,latitude\n1,A,Rome,1,2,3,4')
  const { places } = importTable(table, { id: 'id', brand: 'brand', city: 'city', lng: 'longitude', lat: 'latitude' })
  assert.deepEqual(places.map((p) => p.at), [[3, 4]])
})
test('a malformed row in a joined file is counted against its own header', () => {
  const file = (name: string, text: string) => ({ name, table: readTable(name, text) })
  const table = joinTables([
    file('a.csv', 'id,brand,city,lng,lat\n1,A,Rome,1,2'),
    file('b.csv', 'id,brand,lng,lat,country,source\n2,B,3,4,IT,https://example.com,extra,more'),
  ])
  const { issues } = importTable(table, tableMapping(table))
  const malformed = issues.find((i) => i.message.includes('values for'))!
  assert.equal(malformed.file, 'b.csv')
  assert.match(malformed.message, /8 values for 6 columns/)
})
test('problems are summed up by kind', () => {
  const { issues } = read('x.csv', 'id,brand,city,lng,lat\n1,A,R,1,95\n2,A,R,1,96\n3,,R,1,1')
  assert.deepEqual(summarise(issues).map((s) => s.count), [2, 1])
})
test('shop formats can be joined into one brand', () => {
  assert.deepEqual([...formatsOfOneChain(['Alfa Express', 'Alfa Market', 'Beta', 'La Uno', 'La Due'])], [['Alfa', ['Alfa Express', 'Alfa Market']]])
  assert.deepEqual(renameBrands([place('Alfa Express', 'c'), place('Beta', 'c')], { 'Alfa Express': 'Alfa', Beta: ' ' }).map((p) => p.brand), ['Alfa', 'Beta'])
})
test('villages that share a name are kept apart', () => {
  assert.equal(buildCities([place('A', 'Nowa Wieś', { at: [17, 51] }), place('B', 'Nowa Wieś', { at: [22, 53] }), place('C', 'Nowa Wieś', { at: [17.01, 51] })]).length, 2)
})
test('a row with coordinates wins an ID over a row without them', () => {
  const { places, issues } = read('x.csv', ['id,brand,city,lng,lat', '1,A,Rome,,', '1,A,Rome,12.5,41.9'].join('\n'))
  assert.deepEqual(places.map((p) => [p.id, p.at]), [['1', [12.5, 41.9]]])
  const dropped = issues.find((i) => i.level === 'error')!
  assert.equal(dropped.row, 2)
  assert.match(dropped.message, /row 3/)
  // The other way round, the row that came first keeps the ID.
  const reverse = read('x.csv', 'id,brand,city,lng,lat\n1,A,Rome,12.5,41.9\n1,A,Rome,,')
  assert.deepEqual(reverse.places.map((p) => p.at), [[12.5, 41.9]])
  assert.match(reverse.issues.at(-1)!.message, /already used in row 2/)
})
test('two brands at one address are both kept', () => {
  assert.equal(read('x.csv', 'id,brand,city,lng,lat\n1,A,Rome,12.5,41.9\n2,B,Rome,12.5,41.9').places.length, 2)
})
test('GeoJSON: survives a round trip, rejects other shapes, tolerates missing geometry', () => {
  const places = [place('A', 'Rome', { at: [12.5, 41.9], country: 'Italy', source: 's', capturedAt: '2026-01-01' })]
  assert.deepEqual(read('x.geojson', toGeoJson(places)).places, places)
  assert.throws(() => readTable('x.json', '{"type":"Point"}'), /FeatureCollection/)
  assert.throws(() => readTable('x.json', '{'), /valid JSON/)
  const broken = read('x.geojson', '{"type":"FeatureCollection","features":[{"type":"Feature","properties":{"brand":"A"},"geometry":null}]}')
  assert.equal(broken.issues[0].message, 'No usable coordinates.')
})
test('one All the Places file per brand: joined, with codes, null geometry and stable ids', () => {
  const file = (brand: string, id: string, coordinates: number[] | null) => readTable(`${brand}.geojson`, JSON.stringify({
    type: 'FeatureCollection', features: [{
      type: 'Feature', id, geometry: coordinates && { type: 'Point', coordinates },
      properties: { '@spider': brand, '@source_uri': 'https://example.com', brand, ref: '7', 'addr:city': 'Warszawa', 'addr:country': 'PL' },
    }],
  }))
  const table = joinTables([{ name: 'a.geojson', table: file('Alfa', 'h1', [21, 52]) }, { name: 'b.geojson', table: file('Beta', 'h2', [21, 52]) }, { name: 'c.geojson', table: file('Gama', 'h3', null) }])
  const { places, issues } = importTable(table, tableMapping(table))
  assert.deepEqual(places.map((p) => [p.id, p.brand, p.city, p.country, p.source]), [['h1', 'Alfa', 'Warszawa', 'Poland', 'https://example.com'], ['h2', 'Beta', 'Warszawa', 'Poland', 'https://example.com'], ['h3', 'Gama', 'Warszawa', 'Poland', 'https://example.com']])
  assert.deepEqual(places.map((p) => p.precision), ['address', 'address', 'city'])
  assert.deepEqual(issues.map((i) => [i.file, i.row, i.message]), [['c.geojson', 1, 'No coordinates. Placed in the middle of its city.']])
  assert.throws(() => joinTables([{ name: 'a', table: file('A', '1', null) }, { name: 'b', table: readTable('b.csv', 'brand,lng,lat\nA,1,1') }]), /one kind/)
  assert.equal(countryName('uk'), 'United Kingdom')
  assert.equal(countryName('Polska'), 'Polska')
})
test('CSV export defuses formulas but keeps negative numbers', () => {
  assert.equal(toCsv([['=1+1', 'a,b', -5]]), "'=1+1,\"a,b\",-5")
})
test('street names keep ordinals, drop words that name nothing, and do not shout', () => {
  const name = (...addresses: string[]) => streetName(addresses.map((address) => place('A', 'X', { address })), 'X')
  assert.equal(name('689 5th Avenue', '701 5th Avenue'), '5th Avenue')
  assert.equal(name('The Mall', 'Shopping Centre'), null)
  assert.equal(name('OCEAN CENTRE HARBOUR CITY'), 'Ocean Centre Harbour City')
})
test('the open watch data is clean and carries no contact details', () => {
  const text = readFileSync('public/data/watches.geojson', 'utf8')
  const { places, issues } = read('watches.geojson', text)
  assert.deepEqual(issues, [])
  assert.ok(places.length > 1000 && places.every((p) => p.city && p.country))
  assert.doesNotMatch(text, /phone|opening_hours|[\w.]+@[\w-]+\./)
  assert.ok(buildStreets(places).length > 50)
  assert.equal(new Set(places.map((p) => p.brand)).size, 4)
})
test('the shipped demo is clean', () => {
  for (const year of [2025, 2026]) {
    const { places, issues } = read('demo.geojson', readFileSync(`public/data/demo-${year}.geojson`, 'utf8'))
    assert.deepEqual(issues, [])
    assert.ok(places.length > 500 && places.every((p) => p.source === 'synthetic'))
  }
})
test('the watch data build keeps a valid feature exactly as before', () => {
  const fixes = { partial: {}, exclude: [], set: [] }
  const built = buildFeature('alfa.geojson', 0, {
    properties: { ref: 'spider#7', brand: 'Alfa', name: 'Alfa Boutique', 'addr:city': 'Lyon', 'addr:country': 'FR', website: 'https://example.com' },
    geometry: { type: 'Point', coordinates: [2.3522, 48.8566] },
  }, fixes, '2026-01-01')
  assert.equal(built.id, 'alfa:7')
  assert.equal(built.brand, 'Alfa')
  assert.equal(built.changed, false)
  assert.equal(built.excluded, false)
  // Near the Paris centre, so the city is the common English name, not the one in the list.
  assert.deepEqual(built.feature, {
    type: 'Feature',
    properties: {
      id: 'alfa:7', brand: 'Alfa', name: 'Alfa Paris', country: 'FR', city: 'Paris', address: '',
      precision: 'address', source: 'https://example.com', capturedAt: '2026-01-01',
    },
    geometry: { type: 'Point', coordinates: [2.3522, 48.8566] },
  })
})
test('the watch data build names the file and feature in its errors', () => {
  const fixes = { partial: {}, exclude: [], set: [] }
  const point = (properties: Record<string, string | undefined>, coordinates: unknown = [2.3522, 48.8566]) =>
    ({ properties, geometry: { type: 'Point', coordinates } })
  assert.throws(() => buildFeature('alfa.geojson', 2, point({ brand: 'Alfa' }), fixes, '2026-01-01'), /alfa\.geojson feature 3: no ref\./)
  assert.throws(() => buildFeature('alfa.geojson', 0, point({ ref: '7' }), fixes, '2026-01-01'), /alfa\.geojson feature 1: no brand\./)
  assert.throws(() => buildFeature('alfa.geojson', 0, point({ ref: '7', brand: 'Alfa' }, ['2', '48']), fixes, '2026-01-01'), /feature 1: coordinates are not two finite numbers\./)
  assert.throws(() => buildFeature('alfa.geojson', 0, point({ ref: '7', brand: 'Alfa' }, [200, 48]), fixes, '2026-01-01'), /feature 1: coordinates out of range/)
  // Not a Point, or excluded, is left out rather than an error, whatever its coordinates.
  assert.equal(buildFeature('alfa.geojson', 0, { properties: { ref: '7', brand: 'Alfa' }, geometry: null }, fixes, '2026-01-01').feature, null)
  const excluded = buildFeature('alfa.geojson', 0, point({ ref: '7', brand: 'Alfa' }, 'garbage'),
    { partial: {}, exclude: [{ id: 'alfa:7', reason: 'test' }], set: [] }, '2026-01-01')
  assert.equal(excluded.excluded, true)
  assert.equal(excluded.feature, null)
})
test('the watch data build escapes the brand before putting it in a RegExp', () => {
  assert.equal(escapeRegExp('Alfa (Test) .'), 'Alfa \\(Test\\) \\.')
  const fixes = { partial: {}, exclude: [], set: [] }
  // An unescaped brand would break the RegExp here; escaped, it is matched literally.
  const built = buildFeature('alfa.geojson', 0, {
    properties: { ref: '7', brand: 'Alfa (Test', name: 'Alfa (Test Boutique', 'addr:city': 'Paris' },
    geometry: { type: 'Point', coordinates: [2.3522, 48.8566] },
  }, fixes, '2026-01-01')
  assert.equal(built.feature!.properties.name, 'Alfa (Test Paris')
  // A fixes.set entry still overrides the list, and is reported as changed.
  const fixed = buildFeature('alfa.geojson', 0, {
    properties: { ref: '7', brand: 'Alfa', 'addr:city': 'Lyon' },
    geometry: { type: 'Point', coordinates: [2.3522, 48.8566] },
  }, { partial: {}, exclude: [], set: [{ id: 'alfa:7', values: { 'addr:city': 'Paris' }, reason: 'test' }] }, '2026-01-01')
  assert.equal(fixed.changed, true)
  assert.equal(fixed.feature!.properties.city, 'Paris')
})

test('a street name given in the data wins over the addresses, and survives an import', () => {
  const csv = 'id,brand,city,address,streetName,lng,lat\n1,A,X,1 Rose Gallery,Bluewater,0,51\n2,B,X,2 Rose Gallery,,0.0005,51\n3,C,X,3 Rose Gallery,,0.001,51'
  const { places } = read('x.csv', csv)
  assert.equal(buildStreets(places)[0].label, 'Bluewater')
  assert.equal(buildStreets(places.map(({ streetName: _, ...p }) => p))[0].label, 'Rose Gallery')
  assert.equal(read('x.geojson', toGeoJson(places)).places[0].streetName, 'Bluewater')
})

test('stops that are a few steps apart share one number', () => {
  const order = [[0, 0], [0.002, 0], [0.00205, 0], [0.004, 0]].map(([lng, lat], i) => place(`B${i}`, 'X', { at: [lng, lat] }))
  assert.deepEqual(groupStops(order).map((g) => g.label), ['1', '2-3', '4'])
})

test('shops of an uncounted list stand beside a street once per brand, and only when near', () => {
  const street = [place('A', 'X', { at: [0, 0] }), place('B', 'X', { at: [0.001, 0] })]
  const others = [place('Z', 'X', { at: [0.002, 0] }), place('Z', 'X', { at: [0.0011, 0] }), place('Y', 'X', { at: [0, 0.0001] }), place('W', 'X', { at: [0.01, 0] })]
  assert.deepEqual(alongside(street, others), [others[2], others[1]])
})
test('entries that are not shops are skipped by name, in their own list only', () => {
  const fixes = { partial: {}, exclude: [], set: [], skip: [{ list: 'alfa', name: '\\bltd\\b', reason: 'test' }] }
  const raw = { properties: { ref: '7', brand: 'Alfa', branch: 'Partner Ltd' }, geometry: { type: 'Point', coordinates: [2, 48] } }
  assert.equal(buildFeature('alfa.geojson', 0, raw, fixes, '2026-01-01').feature, null)
  assert.ok(buildFeature('beta.geojson', 0, raw, fixes, '2026-01-01').feature)
})
