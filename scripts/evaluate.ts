/**
 * Shows how well the ranking of gaps fits each brand in your own files. A new method has to beat these figures.
 * Usage: node scripts/evaluate.ts file.geojson [more files]
 */
import { readFileSync } from 'node:fs'
import { basename } from 'node:path'
import { formatsOfOneChain, renameBrands } from '../src/core/brands.ts'
import { buildCities } from '../src/core/cities.ts'
import { importTable, joinTables, readTable, summarise, tableMapping } from '../src/core/importer.ts'
import { testRanking } from '../src/core/whitespace.ts'

const table = joinTables(process.argv.slice(2).map((f) => ({ name: basename(f), table: readTable(f, readFileSync(f, 'utf8')) })))
const loaded = importTable(table, tableMapping(table))
const joined = Object.fromEntries([...formatsOfOneChain([...new Set(loaded.places.map((p) => p.brand))])].flatMap(([chain, formats]) => formats.map((f) => [f, chain])))
const places = renameBrands(loaded.places, joined)
console.log(`${places.length} of ${loaded.total} rows loaded`)
console.table(summarise(loaded.issues))

for (const country of new Set(places.map((p) => p.country))) {
  const cities = buildCities(places.filter((p) => p.country === country))
  const brands = [...new Set(places.map((p) => p.brand))].sort()
  const rows = brands.flatMap((brand) => {
    const result = testRanking(cities, brand)
    return result ? [{ brand, ...result }] : []
  })
  console.log(`\n${country}: ${cities.length} cities`)
  if (rows.length) console.table(rows)
}
