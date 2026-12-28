import { useEffect, useRef } from 'react'
import { AttributionControl, GPUInitializationError, Map as MapLibre, NavigationControl, setWorkerUrl, type GeoJSONSource } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import type { Feature, FeatureCollection, LineString, Point, Polygon } from 'geojson'
import { monogram } from '../core/dial.ts'
import type { LngLat, Place } from '../core/types.ts'
import { LOOK } from '../theme.ts'
import { streetLayers, STREETS_FROM, TILES, worldStyle } from './basemap.ts'
import { ALSO_ZOOM, alsoId, drawIcon, LEVELS, MUTED, PIXEL_RATIO, pinId } from './icons.ts'

setWorkerUrl(workerUrl)

/** A symbol that stands on its own and never joins a cluster. */
export interface Mark { ref: string; at: LngLat; icon: string; rank: number; always?: boolean }
/** `low` puts the place under the middle, clear of the card that covers the top of a small map. */
export type Camera = { at: LngLat; zoom: number; low?: boolean } | { box: [LngLat, LngLat]; maxZoom?: number }

export interface AtlasMapProps {
  places: Place[]
  /** Shown on request, never clustered or counted. */
  also: Place[]
  slots: Map<string, number>
  dialSize: number
  focus: string
  marks: Mark[]
  areas: Feature<Polygon | LineString>[]
  labels: Array<{ label: string; at: LngLat; rank: number; street: boolean }>
  /** Columns on a tilted map, or rings on a flat one. */
  relief: boolean
  /** A new object moves the camera once. */
  camera: Camera | null
  placing: boolean
  /** A picture inside a page: it takes no gesture and no key, so that the page can scroll. */
  still?: boolean
  onPlaces: (places: Place[]) => void
  onMark: (ref: string) => void
  onGround: (at: LngLat) => void
  onZoom: (zoom: number) => void
  /** The browser has no WebGL2, so this map cannot start. */
  onUnsupported: () => void
}

const collection = (features: Feature[]): FeatureCollection => ({ type: 'FeatureCollection', features })
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)')

export function AtlasMap(props: AtlasMapProps) {
  const container = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MapLibre | null>(null)
  const latest = useRef(props)
  latest.current = props

  useEffect(() => {
    let map: MapLibre
    try {
      map = new MapLibre({
        container: container.current!, style: worldStyle(), center: [12, 30], zoom: container.current!.clientWidth > 700 ? 2.1 : 1.1,
        attributionControl: false, maxZoom: 18, minZoom: 0.6, interactive: !latest.current.still, dragRotate: false, pitchWithRotate: false, fadeDuration: REDUCED.matches ? 0 : 250,
      })
    } catch (error) {
      if (!(error instanceof GPUInitializationError)) throw error
      latest.current.onUnsupported()
      return
    }
    mapRef.current = map
    map.touchZoomRotate.disableRotation()
    if (!latest.current.still) map.addControl(new NavigationControl({ showCompass: false }), 'top-right')
    // On a phone the credit goes to the free corner, clear of the legend and its street map switch.
    const narrow = container.current!.clientWidth < 700
    map.addControl(new AttributionControl({ compact: narrow }), narrow ? 'top-left' : 'bottom-right')
    map.setMissingStyleImageResolver((id) => {
      const image = drawIcon(id)
      if (image) map.addImage(id, image, { pixelRatio: PIXEL_RATIO })
    })
    map.on('style.load', () => {
      map.setProjection({ type: 'globe' })
      map.setSky({ 'atmosphere-blend': 0 })
      addLayers(map, latest.current)
      pushData(map, latest.current)
      tilt(map, latest.current.relief)
      if (latest.current.relief) map.setPitch(28)
      addStreets()
    })
    // The streets are asked for on the first close look. Without them the map is plain and still works.
    let asked = false
    const addStreets = () => {
      if (asked || map.getZoom() < STREETS_FROM - 0.5 || !map.getSource('land')) return
      asked = true
      fetch(TILES).then((r) => { if (!r.ok) throw new Error(); return r.json() }).then((tiles: { tiles: string[]; maxzoom: number; attribution: string }) => {
        if (mapRef.current !== map) return
        map.addSource('streets', { type: 'vector', tiles: tiles.tiles, maxzoom: tiles.maxzoom, attribution: tiles.attribution })
        for (const layer of streetLayers()) map.addLayer(layer, map.getLayer('borders') && layer.type !== 'symbol' && layer.type !== 'fill-extrusion' ? 'borders' : 'area-fill')
        tilt(map, latest.current.relief)
        // On a small map the credit is read once and then folds into its button. It would cover the stops.
        setTimeout(() => {
          const credit = map.getContainer().querySelector('.maplibregl-ctrl-attrib.maplibregl-compact-show')
          credit?.classList.remove('maplibregl-compact-show')
          credit?.removeAttribute('open')
        }, 5000)
      }).catch(() => { setTimeout(() => { asked = false }, 30_000) })
    }
    map.on('zoom', addStreets)
    map.on('moveend', () => latest.current.onZoom(map.getZoom()))
    let clicks = 0
    map.on('click', async (event) => {
      const now = latest.current
      const click = ++clicks
      // A newer click, view or dataset overrides an answer that is still on its way.
      const outdated = () => click !== clicks || latest.current.places !== now.places
      if (now.placing) { now.onGround([event.lngLat.lng, event.lngLat.lat]); return }
      const layers = [...CLICKABLE].filter((id) => map.getLayer(id))
      const hit = map.queryRenderedFeatures(event.point, { layers })[0]
      if (!hit) return
      if (hit.layer.id === 'marks' || hit.layer.id === 'fixed') { now.onMark(String(hit.properties.ref)); return }
      if (hit.layer.id.startsWith('pins') || hit.layer.id === 'also') {
        const place = (hit.layer.id === 'also' ? now.also : now.places).find((p) => p.id === hit.properties.id)
        if (place) now.onPlaces([place])
        return
      }
      if (hit.layer.id === 'columns') { map.easeTo({ center: event.lngLat, zoom: Math.min(16, map.getZoom() + 2), duration: REDUCED.matches ? 0 : 650 }); return }
      const source = map.getSource<GeoJSONSource>('places')!
      const cluster = Number(hit.properties.cluster_id)
      const at = (hit.geometry as Point).coordinates as LngLat
      try {
        const zoom = await source.getClusterExpansionZoom(cluster)
        if (outdated()) return
        if (zoom <= 17) { map.easeTo({ center: at, zoom: zoom + 0.3, duration: REDUCED.matches ? 0 : 650 }); return }
        // The members share an address, so no zoom level will part them. List them instead.
        const leaves = await source.getClusterLeaves(cluster, Number(hit.properties.point_count), 0)
        if (outdated()) return
        const ids = new Set(leaves.map((leaf) => leaf.properties?.id))
        now.onPlaces(now.places.filter((p) => ids.has(p.id)))
      } catch { /* The data changed between the click and the answer. The next click works. */ }
    })
    map.on('mousemove', (event) => {
      const layers = [...CLICKABLE].filter((id) => map.getLayer(id))
      const over = layers.length > 0 && map.queryRenderedFeatures(event.point, { layers }).length > 0
      map.getCanvas().style.cursor = latest.current.placing ? 'crosshair' : over ? 'pointer' : ''
    })
    map.getCanvas().setAttribute('aria-label', 'Map of places. Arrow keys move it, plus and minus zoom. In the panel, Cities lists the same places.')
    map.getCanvas().addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' || !latest.current.placing) return
      const { lng, lat } = map.getCenter()
      latest.current.onGround([lng, lat])
    })
    // A handle for the browser tests and for anyone exploring from the console.
    Object.assign(window, { atlasMap: map })
    return () => { map.remove(); mapRef.current = null }
  }, [])

  const { places, also, marks, areas, labels, focus, slots, dialSize, camera, relief } = props

  useEffect(() => {
    const map = mapRef.current
    if (!map?.getSource('places')) return
    // The dial is part of the layer, so a new brand set needs new layers.
    removeLayers(map)
    addLayers(map, latest.current)
    pushData(map, latest.current)
  }, [focus, slots, dialSize])

  useEffect(() => {
    const map = mapRef.current
    if (map?.getSource('places')) pushData(map, latest.current)
  }, [places, also, marks, areas, labels])

  useEffect(() => {
    const map = mapRef.current
    if (!map?.getSource('places')) return
    tilt(map, relief)
    map.easeTo({ pitch: pitchFor(relief, map.getZoom()), duration: REDUCED.matches ? 0 : 900 })
  }, [relief])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !camera) return
    const duration = REDUCED.matches ? 0 : 900
    // The layout may have changed in the same step, and the fit needs the new size.
    map.resize()
    if ('box' in camera) map.fitBounds(camera.box, { padding: map.getContainer().clientWidth < 700 ? { top: 45, bottom: 85, left: 50, right: 60 } : 60, maxZoom: camera.maxZoom ?? 13, pitch: map.getPitch(), duration })
    else map.flyTo({ center: camera.at, zoom: camera.zoom, pitch: pitchFor(latest.current.relief, camera.zoom), offset: [0, camera.low ? map.getContainer().clientHeight * 0.26 : 0], duration })
  }, [camera])

  return <div ref={container} className={props.placing ? 'map placing' : 'map'} data-testid="map" />
}

/** A whole globe is only tipped a little, or its far side takes over. */
const pitchFor = (relief: boolean, zoom: number) => (!relief ? 0 : zoom < 3.5 ? 28 : 52)

const PIN_ZOOM = 7
const CLICKABLE = ['fixed', 'marks', 'pins', 'pins-far', 'clusters', 'also', 'columns']
const OURS = [...CLICKABLE, 'also-far', 'labels', 'labels-street', 'area-line', 'area-fill']
const SOURCES = ['places', 'also', 'marks', 'areas', 'labels']

/** Flat buildings under the rings, standing ones between the columns. */
function tilt(map: MapLibre, relief: boolean): void {
  if (map.getLayer('s-tower')) map.setLayoutProperty('s-tower', 'visibility', relief ? 'visible' : 'none')
}

/** Column height in metres that looks the same at every zoom: about this many pixels for the tallest. */
function columnHeight(pixels: number) {
  const tall = pixels * 78271
  return ['interpolate', ['exponential', 0.5], ['zoom'], 0, ['*', ['get', 'level'], tall], 20, ['*', ['get', 'level'], tall / 2 ** 20]] as never
}

function removeLayers(map: MapLibre): void {
  for (const id of OURS) if (map.getLayer(id)) map.removeLayer(id)
  for (const id of SOURCES) if (map.getSource(id)) map.removeSource(id)
}

function addLayers(map: MapLibre, { dialSize, slots, focus, still }: AtlasMapProps): void {
  const empty = collection([])
  const positions = Array.from({ length: dialSize }, (_, i) => i)
  map.addSource('areas', { type: 'geojson', data: empty })
  map.addSource('also', { type: 'geojson', data: empty })
  map.addSource('labels', { type: 'geojson', data: empty })
  map.addSource('marks', { type: 'geojson', data: empty })
  map.addSource('places', {
    type: 'geojson', data: empty, cluster: true, clusterRadius: 54, clusterMaxZoom: 18, maxzoom: 19,
    clusterProperties: Object.fromEntries(positions.map((i) => [`s${i}`, ['+', ['case', ['==', ['get', 'slot'], i], 1, 0]]])),
  })
  map.addLayer({ id: 'area-fill', type: 'fill', source: 'areas', filter: ['==', ['get', 'kind'], 'radius'], paint: { 'fill-color': LOOK.steel, 'fill-opacity': 0.1 } })
  map.addLayer({
    id: 'area-line', type: 'line', source: 'areas', filter: ['!=', ['get', 'kind'], 'cell'], layout: { 'line-cap': 'round', 'line-join': 'round' },
    // Dashes for the order of the stops. A solid line on a street map would look like a route.
    paint: { 'line-color': ['match', ['get', 'kind'], 'walk', LOOK.ink, LOOK.steel], 'line-width': ['match', ['get', 'kind'], 'walk', 2.5, 2], 'line-dasharray': ['match', ['get', 'kind'], 'walk', ['literal', [0.1, 2.2]], ['literal', [1, 0]]] },
  })
  map.addLayer({
    id: 'columns', type: 'fill-extrusion', source: 'areas', filter: ['==', ['get', 'kind'], 'cell'],
    paint: {
      'fill-extrusion-color': ['interpolate', ['linear'], ['get', 'level'], 0, LOOK.faint, 0.45, LOOK.steel, 1, LOOK.ink] as never,
      // On a phone a taller one would stand behind the switch above the map.
      'fill-extrusion-height': columnHeight(map.getContainer().clientWidth < 700 ? 85 : 150),
      'fill-extrusion-opacity': 0.92,
    },
  })
  const label = { 'text-field': ['get', 'label'] as never, 'text-font': ['Archivo Variable', 'Arial'], 'text-variable-anchor': ['bottom', 'top', 'left', 'right'] as never, 'symbol-sort-key': ['get', 'rank'] as never }
  const ink = { 'text-color': LOOK.place, 'text-halo-color': LOOK.land, 'text-halo-width': 1.8 }
  map.addLayer({ id: 'labels', type: 'symbol', source: 'labels', minzoom: 3, maxzoom: 12, filter: ['!', ['get', 'street']], layout: { ...label, 'text-size': 13, 'text-radial-offset': 2.2, 'text-padding': 14 }, paint: ink })
  // The streets of this atlas are named earlier and larger than any other.
  map.addLayer({ id: 'labels-street', type: 'symbol', source: 'labels', minzoom: 11, maxzoom: 15.5, filter: ['get', 'street'], layout: { ...label, 'text-size': 14, 'text-radial-offset': 2.4, 'text-padding': 4 }, paint: { ...ink, 'text-color': LOOK.ink } })
  map.addLayer({
    id: 'also-far', type: 'circle', source: 'also', maxzoom: ALSO_ZOOM,
    paint: { 'circle-radius': still ? 3 : 2.5, 'circle-color': still ? LOOK.steel : MUTED, 'circle-stroke-color': '#fff', 'circle-stroke-width': 0.8 },
  })
  map.addLayer({ id: 'also', type: 'symbol', source: 'also', minzoom: ALSO_ZOOM, layout: { 'icon-image': ['get', 'icon'], 'icon-allow-overlap': true } })
  const focusSlot = slots.get(focus) ?? -1
  map.addLayer({
    id: 'clusters', type: 'symbol', source: 'places', filter: ['has', 'point_count'],
    layout: {
      'icon-allow-overlap': true, 'icon-ignore-placement': false, 'symbol-sort-key': ['get', 'point_count'],
      'icon-image': ['concat', `dial|${dialSize}|${focusSlot}|`, ['to-string', ['get', 'point_count']], '|',
        ...positions.flatMap((i) => [...(i ? [','] : []), ['to-string', ['ceil', ['*', LEVELS, ['sqrt', ['/', ['get', `s${i}`], ['max', ...positions.map((k) => ['get', `s${k}`])]]]]]]])] as never,
      'icon-size': ['interpolate', ['linear'], ['zoom'], 1, 0.8, 5, 1],
    },
  })
  map.addLayer({
    id: 'pins', type: 'symbol', source: 'places', filter: ['!', ['has', 'point_count']], minzoom: PIN_ZOOM,
    layout: {
      'icon-image': ['get', 'icon'], 'icon-allow-overlap': true, 'icon-size': ['interpolate', ['linear'], ['zoom'], PIN_ZOOM, 0.6, 12, 0.95, 16, 1.2],
      'text-field': ['step', ['zoom'], '', 15.5, ['get', 'brand']], 'text-font': ['Archivo Variable', 'Arial'], 'text-size': 13, 'text-optional': true, 'text-variable-anchor': ['left', 'right', 'top', 'bottom'], 'text-radial-offset': 1.4,
    },
    paint: { 'text-color': LOOK.ink, 'text-halo-color': LOOK.land, 'text-halo-width': 1.8 },
  })
  // Letters are unreadable from far away. A single shop is then a dot.
  map.addLayer({
    id: 'pins-far', type: 'circle', source: 'places', filter: ['!', ['has', 'point_count']], maxzoom: PIN_ZOOM,
    paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 1, 2.6, PIN_ZOOM, 6], 'circle-color': ['case', ['get', 'focus'], LOOK.focus, LOOK.steel], 'circle-stroke-color': '#fff', 'circle-stroke-width': 1.2 },
  })
  // Ranked marks make room for better ones. Fixed marks are facts and are all drawn.
  const mark = { 'icon-image': ['get', 'icon'] as never, 'symbol-sort-key': ['get', 'rank'] as never, 'icon-padding': 0 }
  map.addLayer({ id: 'fixed', type: 'symbol', source: 'marks', filter: ['get', 'always'], layout: { ...mark, 'icon-allow-overlap': true } })
  map.addLayer({ id: 'marks', type: 'symbol', source: 'marks', filter: ['!', ['get', 'always']], layout: mark })
}

function pushData(map: MapLibre, props: AtlasMapProps): void {
  const point = (at: LngLat, properties: Record<string, unknown>): Feature => ({ type: 'Feature', properties, geometry: { type: 'Point', coordinates: at } })
  const set = (id: string, features: Feature[]) => map.getSource<GeoJSONSource>(id)?.setData(collection(features))
  set('places', props.places.map((p) => point(p.at, {
    id: p.id, brand: p.brand, focus: p.brand === props.focus, slot: props.slots.get(p.brand) ?? 0, icon: pinId(monogram(p.brand), p.brand === props.focus, p.precision === 'city'),
  })))
  set('also', props.also.map((p) => point(p.at, { id: p.id, icon: alsoId(monogram(p.brand), p.id.startsWith('overture:')) })))
  set('marks', props.marks.map((m) => point(m.at, { ref: m.ref, icon: m.icon, rank: m.rank, always: m.always ?? false })))
  set('areas', props.areas)
  set('labels', props.labels.map((l) => point(l.at, { label: l.label, rank: l.rank, street: l.street })))
}
