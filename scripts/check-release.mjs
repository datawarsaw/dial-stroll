/**
 * Fails when something that must not be published is in the sources or the build:
 * real brand names, private paths, keys, unknown hosts, unlisted licences.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const failures = []
const walk = (dir) => readdirSync(dir).flatMap((name) => {
  const path = join(dir, name)
  return statSync(path).isDirectory() ? walk(path) : [path.replaceAll('\\', '/')]
})
const tracked = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' }).split('\n').filter((f) => f && existsSync(f))
const built = existsSync('dist') ? walk('dist') : (failures.push('dist is missing. Run the build first.'), [])

const REAL_BRANDS = /\b(rolex|omega watches|cartier|patek|audemars|vacheron|jaeger-?lecoultre|panerai|breitling|tag heuer|hublot|grand seiko|richard mille)\b/i
const PRIVATE = /[A-Z]:\\(AI|Users)\\|pages\.dev|maptiler|notion\.(so|com)|linear\.app/i
const SECRET = /(api[_-]?key|secret|password)\s*[:=]\s*['"][^'"]{8,}|gh[pousr]_[A-Za-z0-9]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY/i
const TEXT = /\.(ts|tsx|js|mjs|json|geojson|css|html|md|svg|yml|txt)$/
for (const file of [...tracked, ...built]) {
  if (!TEXT.test(file) || file === 'scripts/check-release.mjs' || file === 'package-lock.json') continue
  // Ashmore and Cartier Islands is a territory in the boundary file, not the jeweller.
  const text = readFileSync(file, 'utf8').replaceAll('Ashmore and Cartier Is.', '')
  for (const [what, pattern] of [['real brand', REAL_BRANDS], ['private reference', PRIVATE], ['secret', SECRET]]) {
    const hit = text.match(pattern)
    if (hit) failures.push(`${file}: ${what} "${hit[0].slice(0, 40)}"`)
  }
}

const ALLOWED = new Set(['MIT', 'ISC', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', '0BSD', 'OFL-1.1', '(MIT OR Apache-2.0)'])
const shipped = {}
for (const [path, info] of Object.entries(JSON.parse(readFileSync('package-lock.json', 'utf8')).packages)) {
  if (!path || info.dev || info.optional) continue
  shipped[info.license ?? 'none'] = (shipped[info.license ?? 'none'] ?? 0) + 1
  if (!ALLOWED.has(info.license)) failures.push(`${path}: licence ${info.license ?? 'missing'}`)
}

console.log(`${tracked.length} source files, ${built.length} built files, shipped licences ${JSON.stringify(shipped)}`)
if (failures.length) { console.error(failures.join('\n')); process.exit(1) }
console.log('Release check passed.')
