/**
 * Fails when something that must not be published is in the sources or the build:
 * real brand names outside the open data, private paths, keys, unknown hosts, unlisted licences.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const failures = []
const walk = (dir) => readdirSync(dir).flatMap((name) => {
  const path = join(dir, name)
  return statSync(path).isDirectory() ? walk(path) : [path.replaceAll('\\', '/')]
})
const SKIP = /^(node_modules|dist|\.git|test-results|playwright-report|local-data)(\/|$)|\.zip$/
/** Git knows which files count. An unpacked archive has no Git, so there every file counts. */
const tracked = existsSync('.git')
  ? execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' }).split('\n').filter((f) => f && existsSync(f))
  : readdirSync('.').filter((name) => !SKIP.test(name)).flatMap((name) => (statSync(name).isDirectory() ? walk(name) : [name]))
const built = existsSync('dist') ? walk('dist') : (failures.push('dist is missing. Run the build first.'), [])
// The build must ship the licence texts.
if (existsSync('dist')) {
  for (const name of ['LICENSE.txt', 'NOTICE.txt', 'third-party-licences.txt']) {
    if (!existsSync(join('dist', name))) failures.push(`dist/${name} is missing. Run the build first.`)
  }
}

const REAL_BRANDS = /\b(rolex|omega watches|cartier|patek|audemars|vacheron|jaeger-?lecoultre|panerai|breitling|tag heuer|hublot|grand seiko|richard mille|louis vuitton|montblanc|tiffany)\b/i
const PRIVATE = /[A-Z]:\\(AI|Users)\\|pages\.dev|maptiler|notion\.(so|com)|linear\.app/i
const SECRET = /(api[_-]?key|secret|password)\s*[:=]\s*['"][^'"]{8,}|gh[pousr]_[A-Za-z0-9]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY/i
// Hosts the app may name. The second line is only text inside libraries: namespaces, help links, examples.
// Documentation may link anywhere.
const HOSTS = new Set(['tiles.openfreemap.org', 'stroll.wds.quest', 'wds.quest', 'www.alltheplaces.xyz', 'example.com', '127.0.0.1',
  'www.w3.org', 'www.topografix.com', 'github.com', 'maplibre.invalid', 'maplibre.org', 'react.dev', 'wiki.openstreetmap.org'])
/** The open watch data and what describes it. Only these may name real brands and link to their sites. */
const OPEN_DATA = /^((public|dist)\/data\/(watches|houses|reported|earlier)\.geojson|src\/core\/reported(\.test)?\.ts|scripts\/watch-data-fixes\.json|docs\/data\.md)$/
const CONTACT = /[\w.+-]+@[\w-]+\.[a-z]{2,}|"(phone|email|opening_hours)"/i
const TEXT = /\.(ts|tsx|js|mjs|json|geojson|css|html|md|svg|yml|txt)$/
/** Extensionless files such as _headers, LICENSE and NOTICE are text too. */
const isText = (file) => TEXT.test(file) || !file.slice(file.lastIndexOf('/') + 1).includes('.')
for (const file of [...tracked, ...built]) {
  if (!isText(file) || file === 'scripts/check-release.mjs' || file === 'package-lock.json') continue
  // Ashmore and Cartier Islands is a territory in the boundary file, not the jeweller.
  const text = readFileSync(file, 'utf8').replaceAll('Ashmore and Cartier Is.', '')
  for (const [what, pattern] of [...(OPEN_DATA.test(file) ? [['contact detail', CONTACT]] : [['real brand', REAL_BRANDS]]), ['private reference', PRIVATE], ['secret', SECRET]]) {
    const hit = text.match(pattern)
    if (hit) failures.push(`${file}: ${what} "${hit[0].slice(0, 40)}"`)
  }
  if (!OPEN_DATA.test(file) && /^(src\/|public\/|dist\/.*\.(js|css|html)$|index\.html|vite\.config)/.test(file)) {
    for (const [, host] of text.matchAll(/https?:\/\/([a-z0-9.-]+)/gi)) if (!HOSTS.has(host)) failures.push(`${file}: unknown host "${host}"`)
  }
}

const ALLOWED = new Set(['MIT', 'ISC', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', '0BSD', 'OFL-1.1', '(MIT OR Apache-2.0)'])
const shipped = {}
for (const [path, info] of Object.entries(JSON.parse(readFileSync('package-lock.json', 'utf8')).packages)) {
  if (!path || info.dev || info.optional) continue
  shipped[info.license ?? 'none'] = (shipped[info.license ?? 'none'] ?? 0) + 1
  if (!ALLOWED.has(info.license)) failures.push(`${path}: licence ${info.license ?? 'missing'}`)
}

const notices = existsSync('dist/third-party-licences.txt') ? readFileSync('dist/third-party-licences.txt', 'utf8') : ''
for (const [path, info] of Object.entries(JSON.parse(readFileSync('package-lock.json', 'utf8')).packages)) {
  if (!path || info.dev || info.optional) continue
  if (!notices.includes(`${path.replace(/^.*node_modules\//, '')} ${info.version}\n`)) failures.push(`${path}: missing from third-party-licences.txt`)
}

console.log(`${tracked.length} source files, ${built.length} built files, shipped licences ${JSON.stringify(shipped)}`)
if (failures.length) { console.error(failures.join('\n')); process.exit(1) }
console.log('Release check passed.')
