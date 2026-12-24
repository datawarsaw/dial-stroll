import type { StyleSpecification } from 'maplibre-gl'

export type Basemap = 'plain' | 'streets'
export const STREET_STYLE = 'https://tiles.openfreemap.org/styles/positron'

/** Built from files in this app. It makes no request to anyone else. */
export function plainStyle(): StyleSpecification {
  const file = (name: string) => new URL(`data/${name}`, document.baseURI).href
  return {
    version: 8,
    sources: {
      land: { type: 'geojson', data: file('land.geojson'), tolerance: 0.2, attribution: 'Natural Earth' },
      borders: { type: 'geojson', data: file('borders.geojson'), tolerance: 0.2 },
    },
    layers: [
      { id: 'sea', type: 'background', paint: { 'background-color': '#b9c8dc' } },
      { id: 'land', type: 'fill', source: 'land', paint: { 'fill-color': '#edf0f3', 'fill-antialias': true } },
      { id: 'coast', type: 'line', source: 'land', paint: { 'line-color': '#8fa3c0', 'line-width': 0.6 } },
      { id: 'borders', type: 'line', source: 'borders', paint: { 'line-color': '#b4bfce', 'line-width': 0.8 } },
    ],
  }
}

export async function streetStyle(signal: AbortSignal): Promise<StyleSpecification> {
  const response = await fetch(STREET_STYLE, { signal })
  if (!response.ok) throw new Error(`The street map answered with status ${response.status}.`)
  const style = await response.json() as StyleSpecification
  if (style.version !== 8 || !Array.isArray(style.layers)) throw new Error('The street map sent an unknown format.')
  return style
}
