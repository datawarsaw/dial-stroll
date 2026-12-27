import type { LayerSpecification, StyleSpecification } from 'maplibre-gl'
import { LOOK } from '../theme.ts'

/** Free vector tiles of OpenStreetMap data, without a key. Asked for only once the reader is close enough to need them. */
export const TILES = 'https://tiles.openfreemap.org/planet'
export const STREETS_FROM = 5.5

/** The world from files in this app. It stays when the detailed tiles do not arrive. */
export function worldStyle(): StyleSpecification {
  const file = (name: string) => new URL(`data/${name}`, document.baseURI).href
  return {
    version: 8,
    sources: {
      land: { type: 'geojson', data: file('land.geojson'), tolerance: 0.2, attribution: 'Natural Earth' },
      borders: { type: 'geojson', data: file('borders.geojson'), tolerance: 0.2 },
    },
    layers: [
      { id: 'sea', type: 'background', paint: { 'background-color': LOOK.sea } },
      { id: 'land', type: 'fill', source: 'land', paint: { 'fill-color': LOOK.land, 'fill-antialias': true } },
      { id: 'coast', type: 'line', source: 'land', paint: { 'line-color': LOOK.coast, 'line-width': 0.6 } },
      { id: 'borders', type: 'line', source: 'borders', paint: { 'line-color': LOOK.border, 'line-width': 0.8 } },
    ],
  }
}

const fade = (from: number, to: number, opacity = 1) => ['interpolate', ['linear'], ['zoom'], from, 0, to, opacity] as never
const width = (...stops: number[]) => ['interpolate', ['exponential', 1.6], ['zoom'], ...stops] as never
const NAME = ['coalesce', ['get', 'name_en'], ['get', 'name:en'], ['get', 'name:latin'], ['get', 'name']] as never
const FONT = ['Archivo Variable', 'Arial']
const road = (...classes: string[]) => ['all', ['match', ['get', 'class'], classes, true, false], ['!=', ['get', 'brunnel'], 'tunnel']] as never
const MAIN = ['motorway', 'trunk', 'primary']
const MIDDLE = ['secondary', 'tertiary']
const SMALL = ['minor', 'service']

/** More appears the closer the reader comes: water and main roads, then every street, then buildings and names. */
export function streetLayers(): LayerSpecification[] {
  const tiles = { source: 'streets' } as const
  const line = { 'line-cap': 'round', 'line-join': 'round' } as const
  return [
    { id: 's-ground', type: 'background', minzoom: STREETS_FROM, paint: { 'background-color': LOOK.land, 'background-opacity': fade(STREETS_FROM, 7) } },
    { id: 's-green', type: 'fill', ...tiles, 'source-layer': 'landcover', minzoom: 7, filter: ['match', ['get', 'class'], ['grass', 'wood'], true, false], paint: { 'fill-color': LOOK.green, 'fill-opacity': fade(7, 10, 0.8) } },
    { id: 's-park', type: 'fill', ...tiles, 'source-layer': 'park', minzoom: 8, paint: { 'fill-color': LOOK.green, 'fill-opacity': fade(8, 11, 0.6) } },
    { id: 's-water', type: 'fill', ...tiles, 'source-layer': 'water', minzoom: STREETS_FROM, filter: ['!=', ['get', 'brunnel'], 'tunnel'], paint: { 'fill-color': LOOK.sea, 'fill-opacity': fade(STREETS_FROM, 7) } },
    { id: 's-river', type: 'line', ...tiles, 'source-layer': 'waterway', minzoom: 8, paint: { 'line-color': LOOK.sea, 'line-width': width(8, 0.5, 14, 3), 'line-opacity': fade(8, 9) } },
    { id: 's-building', type: 'fill', ...tiles, 'source-layer': 'building', minzoom: 13, paint: { 'fill-color': LOOK.building, 'fill-opacity': fade(13, 14.5) } },
    { id: 's-path', type: 'line', ...tiles, 'source-layer': 'transportation', minzoom: 14, filter: road('path', 'pedestrian'), layout: line, paint: { 'line-color': LOOK.road, 'line-width': width(14, 0.8, 18, 6), 'line-opacity': fade(14, 15) } },
    { id: 's-rail', type: 'line', ...tiles, 'source-layer': 'transportation', minzoom: 11, filter: road('rail'), paint: { 'line-color': LOOK.casing, 'line-width': width(11, 0.6, 16, 2), 'line-opacity': fade(11, 12) } },
    { id: 's-small-edge', type: 'line', ...tiles, 'source-layer': 'transportation', minzoom: 12, filter: road(...SMALL), layout: line, paint: { 'line-color': LOOK.casing, 'line-width': width(12, 0.8, 18, 17), 'line-opacity': fade(12, 13) } },
    { id: 's-middle-edge', type: 'line', ...tiles, 'source-layer': 'transportation', minzoom: 9, filter: road(...MIDDLE), layout: line, paint: { 'line-color': LOOK.casing, 'line-width': width(9, 0.8, 18, 25), 'line-opacity': fade(9, 10) } },
    { id: 's-main-edge', type: 'line', ...tiles, 'source-layer': 'transportation', minzoom: 6, filter: road(...MAIN), layout: line, paint: { 'line-color': LOOK.casing, 'line-width': width(6, 0.8, 10, 2.6, 18, 31), 'line-opacity': fade(6, 7.5) } },
    { id: 's-small', type: 'line', ...tiles, 'source-layer': 'transportation', minzoom: 13, filter: road(...SMALL), layout: line, paint: { 'line-color': LOOK.road, 'line-width': width(13, 0.8, 18, 14), 'line-opacity': fade(13, 14) } },
    { id: 's-middle', type: 'line', ...tiles, 'source-layer': 'transportation', minzoom: 11, filter: road(...MIDDLE), layout: line, paint: { 'line-color': LOOK.road, 'line-width': width(11, 0.8, 18, 21), 'line-opacity': fade(11, 12) } },
    { id: 's-main', type: 'line', ...tiles, 'source-layer': 'transportation', minzoom: 9, filter: road(...MAIN), layout: line, paint: { 'line-color': LOOK.road, 'line-width': width(9, 0.8, 18, 27), 'line-opacity': fade(9, 10.5) } },
    { id: 's-tower', type: 'fill-extrusion', ...tiles, 'source-layer': 'building', minzoom: 13.5, layout: { visibility: 'none' }, paint: { 'fill-extrusion-color': LOOK.building, 'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 8], 'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0], 'fill-extrusion-opacity': fade(13.5, 15, 0.8) } },
    { id: 's-name', type: 'symbol', ...tiles, 'source-layer': 'transportation_name', minzoom: 13.5, filter: ['match', ['get', 'class'], ['path', 'rail', 'service'], false, true],
      layout: { 'symbol-placement': 'line', 'text-field': NAME, 'text-font': FONT, 'text-size': width(13.5, 10.5, 17, 14), 'text-padding': 8 }, paint: { 'text-color': LOOK.place, 'text-halo-color': LOOK.land, 'text-halo-width': 1.6 } },
    { id: 's-place', type: 'symbol', ...tiles, 'source-layer': 'place', minzoom: 10, filter: ['match', ['get', 'class'], ['suburb', 'quarter', 'neighbourhood', 'town'], true, false],
      layout: { 'text-field': NAME, 'text-font': FONT, 'text-size': 12, 'text-max-width': 8, 'text-padding': 18 }, paint: { 'text-color': LOOK.soft, 'text-halo-color': LOOK.land, 'text-halo-width': 1.6, 'text-opacity': fade(10, 11) } },
  ]
}
