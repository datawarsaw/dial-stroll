/** Collects the licence text of every package that ends up in the build. */
import { readdirSync, readFileSync } from 'node:fs'

interface Entry { name: string; version: string; licence: string; text: string }

export function shippedPackages(): Entry[] {
  const { packages } = JSON.parse(readFileSync('package-lock.json', 'utf8')) as {
    packages: Record<string, { version: string; license?: string; dev?: boolean; optional?: boolean }>
  }
  return Object.entries(packages)
    // `world-atlas` is a development tool here, but the map data made from it is shipped.
    .filter(([path, info]) => path && ((!info.dev && !info.optional) || path === 'node_modules/world-atlas'))
    .map(([path, info]) => {
      const files = readdirSync(path).filter((f) => /^(licen[cs]e|notice|copying)/i.test(f)).sort()
      // Some packages keep the licence at the end of the readme.
      const readme = files.length ? undefined : readdirSync(path).find((f) => /^readme/i.test(f))
      const inReadme = readme && readFileSync(`${path}/${readme}`, 'utf8').match(/^#+\s*licen[cs]e[\s\S]*/im)?.[0].trim()
      const text = inReadme || files.map((f) => readFileSync(`${path}/${f}`, 'utf8').trim()).join('\n\n')
      return {
        name: path.replace(/^.*node_modules\//, ''), version: info.version, licence: info.license ?? 'not stated',
        text: text || `The package has no licence file. It declares ${info.license ?? 'no licence'} in package.json.`,
      }
    })
    .sort((a, b) => a.name.localeCompare(b.name))
}

export function licenceText(): string {
  const rule = '='.repeat(72)
  return [
    'This application contains the software and data listed below.',
    'Country shapes: Natural Earth, public domain.',
    ...shippedPackages().map((p) => `${rule}\n${p.name} ${p.version}\n${p.licence}\n${rule}\n\n${p.text}`),
  ].join('\n\n') + '\n'
}
