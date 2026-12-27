/** A plain 2D map for browsers without WebGL2. It takes the same input as the full map. */
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import type { FeatureCollection, Geometry, Position } from 'geojson'
import { LOOK } from '../theme.ts'
import { ALSO_ZOOM, alsoId, dialId, drawIcon, FOCUS, INK, MUTED, PIXEL_RATIO, pinId, STEEL } from './icons.ts'
import { monogram } from '../core/dial.ts'
import { bounds, wrapLng } from '../core/geo.ts'
import type { LngLat, Place } from '../core/types.ts'
import type { AtlasMapProps } from './AtlasMap.tsx'

interface View { at: LngLat; zoom: number }
interface Hit { x: number; y: number; r: number; act: () => void }
const MIN = 0.6
const MAX = 18
const JOIN = 46
const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n))

/** Web Mercator, with the world 1 wide. */
const flat = ([lng, lat]: Position): [number, number] =>
  [lng / 360 + 0.5, 0.5 - Math.log(Math.tan(Math.PI / 4 + (clamp(lat, -85, 85) * Math.PI) / 360)) / (2 * Math.PI)]
const round = (x: number, y: number): LngLat =>
  [wrapLng((x - 0.5) * 360), (Math.atan(Math.exp((0.5 - y) * 2 * Math.PI)) * 360) / Math.PI - 90]

/** Every ring and line of a file, already projected. The borders are one bare geometry. */
const linesOf = (file: FeatureCollection | Geometry): Array<[number, number][]> => ('features' in file ? file.features.map((f) => f.geometry) : [file]).flatMap((g) =>
  (g.type === 'Polygon' || g.type === 'MultiLineString' ? g.coordinates : g.type === 'MultiPolygon' ? g.coordinates.flat() : g.type === 'LineString' ? [g.coordinates] : [])
    .map((line) => line.map(flat)))

const icons = new Map<string, HTMLCanvasElement | null>()
function icon(id: string): HTMLCanvasElement | null {
  if (!icons.has(id)) {
    const image = drawIcon(id)
    const canvas = image && Object.assign(document.createElement('canvas'), { width: image.width, height: image.height })
    canvas?.getContext('2d')!.putImageData(image!, 0, 0)
    icons.set(id, canvas)
  }
  return icons.get(id)!
}

export function FlatMap(props: AtlasMapProps) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const hits = useRef<Hit[]>([])
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null)
  const [size, setSize] = useState<[number, number]>([0, 0])
  const [view, setView] = useState<View>({ at: [12, 30], zoom: 1.1 })
  const [ground, setGround] = useState<{ land: [number, number][][]; borders: [number, number][][] }>({ land: [], borders: [] })
  const { places, also, marks, areas, labels, slots, dialSize, focus, camera, placing, onZoom } = props

  const move = (at: LngLat, zoom: number) => setView({ at: [wrapLng(at[0]), clamp(at[1], -80, 80)], zoom: clamp(zoom, MIN, MAX) })
  /** Same fit padding as AtlasMap: on a phone the legend sits at the bottom left. */
  const fit = ([a, b]: [LngLat, LngLat], maxZoom: number): View => {
    const [x1, y2] = flat(a)
    const [x2, y1] = flat(b)
    const pad = size[0] < 700 ? { top: 45, bottom: 85, left: 50, right: 60 } : { top: 60, bottom: 60, left: 60, right: 60 }
    const room = Math.min((size[0] - pad.left - pad.right) / Math.max(x2 - x1, 1e-9), (size[1] - pad.top - pad.bottom) / Math.max(y2 - y1, 1e-9))
    const zoom = Math.min(maxZoom, Math.log2(Math.max(room, 1) / 512))
    // Shift the centre so the box sits inside the padded area, clear of the legend.
    const world = 512 * 2 ** zoom
    const cx = (x1 + x2) / 2 - (pad.left - pad.right) / 2 / world
    const cy = (y1 + y2) / 2 - (pad.top - pad.bottom) / 2 / world
    return { at: round(cx, cy), zoom }
  }
  /** The place under a point of the canvas. */
  const under = (x: number, y: number): LngLat => {
    const world = 512 * 2 ** view.zoom
    const [cx, cy] = flat(view.at)
    return round(cx + (x - size[0] / 2) / world, cy + (y - size[1] / 2) / world)
  }

  useEffect(() => {
    const load = async (name: string) => linesOf(await (await fetch(new URL(`data/${name}.geojson`, document.baseURI))).json() as FeatureCollection | Geometry)
    // Without the coastlines the places are still drawn.
    Promise.all([load('land'), load('borders')]).then(([land, borders]) => setGround({ land, borders })).catch(() => {})
    const watch = new ResizeObserver(([entry]) => setSize([entry.contentRect.width, entry.contentRect.height]))
    watch.observe(canvas.current!)
    return () => watch.disconnect()
  }, [])
  useEffect(() => { onZoom(view.zoom) }, [view.zoom])
  const ready = size[0] > 0
  useEffect(() => {
    if (!ready || !camera) return
    const next = 'box' in camera ? fit(camera.box, camera.maxZoom ?? 13) : camera
    move(next.at, next.zoom)
  }, [camera, ready])

  useEffect(() => {
    const element = canvas.current!
    const [width, height] = size
    const scale = devicePixelRatio || 1
    element.width = width * scale
    element.height = height * scale
    const c = element.getContext('2d')
    if (!c || !width) return
    c.scale(scale, scale)
    const world = 512 * 2 ** view.zoom
    const [cx, cy] = flat(view.at)
    const left = width / 2 - cx * world
    const top = height / 2 - cy * world
    const copies = [-1, 0, 1].filter((n) => left + (n + 1) * world > 0 && left + n * world < width)
    const trace = (lines: [number, number][][]) => {
      c.beginPath()
      for (const n of copies) for (const line of lines) line.forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](left + (x + n) * world, top + y * world))
    }
    c.fillStyle = LOOK.sea
    c.fillRect(0, 0, width, height)
    trace(ground.land)
    c.fillStyle = LOOK.land
    c.fill('evenodd')
    c.strokeStyle = LOOK.coast
    c.lineWidth = 0.6
    c.stroke()
    trace(ground.borders)
    c.strokeStyle = LOOK.border
    c.stroke()
    for (const { geometry, properties } of areas) {
      const cell = properties?.kind === 'cell'
      trace((geometry.type === 'Polygon' ? geometry.coordinates : [geometry.coordinates]).map((line) => line.map(flat)))
      c.fillStyle = STEEL
      c.globalAlpha = cell ? 0.25 + 0.65 * Number(properties?.level) : 0.1
      if (geometry.type === 'Polygon') c.fill()
      c.globalAlpha = 1
      c.strokeStyle = cell ? '#fff' : properties?.kind === 'walk' ? INK : STEEL
      c.lineWidth = cell ? 0.6 : properties?.kind === 'walk' ? 3.5 : 2
      c.stroke()
    }

    const found: Hit[] = []
    /** Where a position is on the canvas, in the copy of the world nearest to the middle. */
    const spot = (at: LngLat): [number, number] | null => {
      const [px, py] = flat(at)
      const x = left + (px + Math.round(cx - px)) * world
      const y = top + py * world
      return x > -40 && x < width + 40 && y > -40 && y < height + 40 ? [x, y] : null
    }
    const put = (id: string, x: number, y: number, act: () => void) => {
      const image = icon(id)
      if (!image) return
      const [w, h] = [image.width / PIXEL_RATIO, image.height / PIXEL_RATIO]
      c.drawImage(image, x - w / 2, y - h / 2, w, h)
      found.push({ x, y, r: w / 2, act })
    }

    for (const place of also) {
      const at = spot(place.at)
      if (!at) continue
      if (view.zoom >= ALSO_ZOOM) { put(alsoId(monogram(place.brand), place.id.startsWith('overture:')), ...at, () => props.onPlaces([place])); continue }
      c.beginPath()
      c.arc(...at, 2.5, 0, 2 * Math.PI)
      c.fillStyle = props.still ? STEEL : MUTED
      c.fill()
    }

    // Places closer than a symbol is wide are drawn as one. A grid keeps large files quick.
    const cells = new Map<string, Array<{ x: number; y: number; members: Place[] }>>()
    for (const place of places) {
      const at = spot(place.at)
      if (!at) continue
      const [i, j] = at.map((n) => Math.floor(n / JOIN))
      let near: { x: number; y: number; members: Place[] } | undefined
      for (let di = -1; di <= 1 && !near; di += 1) for (let dj = -1; dj <= 1 && !near; dj += 1) {
        near = cells.get(`${i + di},${j + dj}`)?.find((g) => Math.hypot(g.x - at[0], g.y - at[1]) < JOIN)
      }
      if (near) near.members.push(place)
      else cells.set(`${i},${j}`, [...(cells.get(`${i},${j}`) ?? []), { x: at[0], y: at[1], members: [place] }])
    }
    for (const { x, y, members } of [...cells.values()].flat()) {
      if (members.length === 1) {
        const [p] = members
        put(pinId(monogram(p.brand), p.brand === focus, p.precision === 'city'), x, y, () => props.onPlaces([p]))
        continue
      }
      const present = Array.from({ length: dialSize }, () => 0)
      for (const p of members) present[slots.get(p.brand) ?? 0] = 1
      put(dialId(present, slots.get(focus) ?? -1, String(members.length)), x, y, () => {
        const next = fit(bounds(members.map((p) => p.at))!, MAX)
        // No zoom will part places at one address. List them instead.
        if (view.zoom >= MAX - 0.5) props.onPlaces(members)
        else move(next.at, Math.max(next.zoom, view.zoom + 1))
      })
    }
    // Better marks come first and push out those they would cover. Fixed marks are all drawn.
    for (const mark of [...marks].sort((a, b) => a.rank - b.rank)) {
      const at = spot(mark.at)
      if (at && (mark.always || !found.some((h) => Math.hypot(h.x - at[0], h.y - at[1]) < JOIN))) put(mark.icon, ...at, () => props.onMark(mark.ref))
    }
    if (view.zoom >= 3) {
      c.font = '13px "Archivo Variable", Arial, sans-serif'
      c.textAlign = 'center'
      c.lineWidth = 3
      const taken: Array<[number, number, number]> = []
      for (const { label, at } of [...labels].sort((a, b) => a.rank - b.rank)) {
        const p = spot(at)
        if (!p) continue
        const half = c.measureText(label).width / 2 + 7
        const y = p[1] - 30
        if (taken.some(([tx, ty, t]) => Math.abs(tx - p[0]) < t + half && Math.abs(ty - y) < 20)
          || found.some((h) => Math.abs(h.x - p[0]) < h.r + half && Math.abs(h.y - y + 4) < h.r + 6)) continue
        taken.push([p[0], y, half])
        c.strokeStyle = LOOK.land
        c.strokeText(label, p[0], y)
        c.fillStyle = LOOK.place
        c.fillText(label, p[0], y)
      }
    }
    hits.current = found
  }, [size, view, ground, places, also, marks, areas, labels, slots, dialSize, focus])

  const spotOf = (e: PointerEvent): [number, number] => {
    const box = canvas.current!.getBoundingClientRect()
    return [e.clientX - box.left, e.clientY - box.top]
  }
  const pan = (dx: number, dy: number) => move(under(size[0] / 2 + dx, size[1] / 2 + dy), view.zoom)

  return (
    <div className={placing ? 'map placing' : 'map'} data-testid="flat-map">
      <canvas ref={canvas} className="flat" tabIndex={0} role="application" style={{ outlineColor: FOCUS }}
        aria-label="Simple map of places. Arrow keys move it, plus and minus zoom. The lists in the panel hold the same places."
        onPointerDown={(e) => { const [x, y] = spotOf(e); drag.current = { x, y, moved: false }; e.currentTarget.setPointerCapture(e.pointerId) }}
        onPointerMove={(e) => {
          const from = drag.current
          const [x, y] = spotOf(e)
          if (!from || (!from.moved && Math.hypot(x - from.x, y - from.y) < 5)) return
          pan(from.x - x, from.y - y)
          drag.current = { x, y, moved: true }
        }}
        onPointerCancel={() => { drag.current = null }}
        onPointerUp={(e) => {
          const from = drag.current
          drag.current = null
          if (!from || from.moved) return
          const [x, y] = spotOf(e)
          if (placing) props.onGround(under(x, y))
          else hits.current.findLast((h) => Math.hypot(h.x - x, h.y - y) <= Math.max(h.r, 14))?.act()
        }}
        onKeyDown={(e) => {
          const step = { ArrowLeft: [-100, 0], ArrowRight: [100, 0], ArrowUp: [0, -100], ArrowDown: [0, 100] }[e.key]
          if (step) pan(step[0], step[1])
          else if (e.key === '+' || e.key === '=') move(view.at, view.zoom + 1)
          else if (e.key === '-') move(view.at, view.zoom - 1)
          else if (e.key === 'Enter' && placing) props.onGround(view.at)
          else return
          e.preventDefault()
        }} />
      <div className="flat-zoom">
        <button aria-label="Zoom in" onClick={() => move(view.at, view.zoom + 1)}>+</button>
        <button aria-label="Zoom out" onClick={() => move(view.at, view.zoom - 1)}>−</button>
      </div>
      <small className="flat-credit">Natural Earth</small>
    </div>
  )
}
