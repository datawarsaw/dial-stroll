import { useEffect, useRef } from 'react'
import { AttributionControl, GPUInitializationError, Map as MapLibre, NavigationControl, setWorkerUrl, type GeoJSONSource, type StyleSpecification } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import type { Feature, FeatureCollection, LineString, Point, Polygon } from 'geojson'
import { monogram } from '../core/dial.ts'
import type { LngLat, Place } from '../core/types.ts'
import { plainStyle, streetStyle, type Basemap } from './basemap.ts'
import { ALSO_ZOOM, alsoId, drawIcon, MUTED, PIXEL_RATIO, pinId } from './icons.ts'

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
  labels: Array<{ label: string; at: LngLat; rank: number }>
  basemap: Basemap
  /** A new object moves the camera once. */
  camera: Camera | null
  placing: boolean
  onPlaces: (places: Place[]) => void
  onMark: (ref: string) => void
  onGround: (at: LngLat) => void
  onZoom: (zoom: number) => void
  onBasemapError: (message: string) => void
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
        container: container.current!, style: plainStyle(), center: [12, 30], zoom: container.current!.clientWidth > 700 ? 2.1 : 1.1,
        attributionControl: false, maxZoom: 18, minZoom: 0.6, dragRotate: false, pitchWithRotate: false,
      })
    } catch (error) {
      if (!(error instanceof GPUInitializationError)) throw error
      latest.current.onUnsupported()
      return
    }
    mapRef.current = map
    map.touchZoomRotate.disableRotation()
    map.addControl(new NavigationControl({ showCompass: false }), 'top-right')
    // On a phone the credit goes to the free corner, clear of the legend and its street map switch.
    const narrow = container.current!.clientWidth < 700
    map.addControl(new AttributionControl({ compact: narrow }), narrow ? 'top-left' : 'bottom-right')
    map.setMissingStyleImageResolver((id) => {
      const image = drawIcon(id)
      if (image) map.addImage(id, image, { pixelRatio: PIXEL_RATIO })
    })
    // `style.load` fires again after every basemap switch, which drops our layers.
    map.on('style.load', () => {
      map.setProjection({ type: 'globe' })
      map.setSky({ 'atmosphere-blend': 0 })
      addLayers(map, latest.current)
      pushData(map, latest.current)
    })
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
      if (hit.layer.id === 'pins' || hit.layer.id === 'also') {
        const place = (hit.layer.id === 'also' ? now.also : now.places).find((p) => p.id === hit.properties.id)
        if (place) now.onPlaces([place])
        return
      }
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

  const { places, also, marks, areas, labels, focus, slots, dialSize, camera, basemap } = props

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

  const shown = useRef<Basemap>('plain')
  useEffect(() => {
    const map = mapRef.current
    if (!map || shown.current === basemap) return
    const abort = new AbortController()
    const apply = (style: StyleSpecification) => { shown.current = basemap; map.setStyle(style, { diff: false }) }
    if (basemap === 'plain') apply(plainStyle())
    else streetStyle(abort.signal).then(apply).catch((error: Error) => {
      if (!abort.signal.aborted) latest.current.onBasemapError(error.message)
    })
    return () => abort.abort()
  }, [basemap])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !camera) return
    const duration = REDUCED.matches ? 0 : 900
    // The layout may have changed in the same step, and the fit needs the new size.
    map.resize()
    if ('box' in camera) map.fitBounds(camera.box, { padding: map.getContainer().clientWidth < 700 ? { top: 45, bottom: 85, left: 50, right: 60 } : 60, maxZoom: camera.maxZoom ?? 13, duration })
    else map.flyTo({ center: camera.at, zoom: camera.zoom, offset: [0, camera.low ? map.getContainer().clientHeight * 0.26 : 0], duration })
  }, [camera])

  return <div ref={container} className={props.placing ? 'map placing' : 'map'} data-testid="map" />
}

const CLICKABLE = ['fixed', 'marks', 'pins', 'clusters', 'also']
const OURS = [...CLICKABLE, 'also-far', 'labels', 'area-line', 'area-fill']
const SOURCES = ['places', 'also', 'marks', 'areas', 'labels']

function removeLayers(map: MapLibre): void {
  for (const id of OURS) if (map.getLayer(id)) map.removeLayer(id)
  for (const id of SOURCES) if (map.getSource(id)) map.removeSource(id)
}

function addLayers(map: MapLibre, { dialSize, slots, focus }: AtlasMapProps): void {
  const empty = collection([])
  const positions = Array.from({ length: dialSize }, (_, i) => i)
  map.addSource('areas', { type: 'geojson', data: empty })
  map.addSource('also', { type: 'geojson', data: empty })
  map.addSource('labels', { type: 'geojson', data: empty })
  map.addSource('marks', { type: 'geojson', data: empty })
  map.addSource('places', {
    type: 'geojson', data: empty, cluster: true, clusterRadius: 46, clusterMaxZoom: 18, maxzoom: 19,
    clusterProperties: Object.fromEntries(positions.map((i) => [`s${i}`, ['max', ['case', ['==', ['get', 'slot'], i], 1, 0]]])),
  })
  map.addLayer({
    id: 'area-fill', type: 'fill', source: 'areas', filter: ['==', ['geometry-type'], 'Polygon'],
    paint: {
      'fill-color': ['case', ['==', ['get', 'kind'], 'cell'],
        ['interpolate', ['linear'], ['get', 'level'], 0, '#c6d1ee', 0.5, '#6f86d3', 1, '#1f369b'], '#2743b5'],
      'fill-opacity': ['case', ['==', ['get', 'kind'], 'cell'], 0.82, 0.1],
    },
  })
  map.addLayer({
    id: 'area-line', type: 'line', source: 'areas',
    paint: { 'line-color': ['match', ['get', 'kind'], 'cell', '#fff', 'walk', '#16244d', '#2743b5'], 'line-width': ['match', ['get', 'kind'], 'cell', 0.6, 'walk', 3.5, 2] },
  })
  // City names come from the dataset. The street map brings its own, so only the plain one needs them.
  if (map.getSource('land')) {
    map.addLayer({
      id: 'labels', type: 'symbol', source: 'labels', minzoom: 3,
      layout: {
        'text-field': ['get', 'label'], 'text-font': ['Archivo Variable', 'Arial'], 'text-size': 13,
        'text-variable-anchor': ['bottom', 'top', 'left', 'right'], 'text-radial-offset': 2.2, 'symbol-sort-key': ['get', 'rank'], 'text-padding': 14,
      },
      paint: { 'text-color': '#33426b', 'text-halo-color': '#edf0f3', 'text-halo-width': 1.6 },
    })
  }
  map.addLayer({
    id: 'also-far', type: 'circle', source: 'also', maxzoom: ALSO_ZOOM,
    paint: { 'circle-radius': 2.5, 'circle-color': MUTED, 'circle-stroke-color': '#fff', 'circle-stroke-width': 0.8 },
  })
  map.addLayer({ id: 'also', type: 'symbol', source: 'also', minzoom: ALSO_ZOOM, layout: { 'icon-image': ['get', 'icon'], 'icon-allow-overlap': true } })
  const focusSlot = slots.get(focus) ?? -1
  map.addLayer({
    id: 'clusters', type: 'symbol', source: 'places', filter: ['has', 'point_count'],
    layout: {
      'icon-allow-overlap': true, 'icon-ignore-placement': false, 'symbol-sort-key': ['get', 'point_count'],
      'icon-image': ['concat', `dial|${dialSize}|${focusSlot}|`, ['to-string', ['get', 'point_count']], '|',
        ...positions.flatMap((i) => [...(i ? [','] : []), ['to-string', ['get', `s${i}`]]])] as never,
    },
  })
  map.addLayer({
    id: 'pins', type: 'symbol', source: 'places', filter: ['!', ['has', 'point_count']],
    layout: { 'icon-image': ['get', 'icon'], 'icon-allow-overlap': true },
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
    id: p.id, slot: props.slots.get(p.brand) ?? 0, icon: pinId(monogram(p.brand), p.brand === props.focus, p.precision === 'city'),
  })))
  set('also', props.also.map((p) => point(p.at, { id: p.id, icon: alsoId(monogram(p.brand)) })))
  set('marks', props.marks.map((m) => point(m.at, { ref: m.ref, icon: m.icon, rank: m.rank, always: m.always ?? false })))
  set('areas', props.areas)
  set('labels', props.labels.map((l) => point(l.at, { label: l.label, rank: l.rank })))
}
