/** Draws map symbols on demand. The id of a symbol is its full description. */
import { slotAngles } from '../core/dial.ts'

export const INK = '#16244d'
export const STEEL = '#2743b5'
export const FOCUS = '#d3281c'
export const MUTED = '#5a6787'
const FAINT = '#c3ccdf'
const FONT = '"Archivo Variable", Arial, sans-serif'
export const PIXEL_RATIO = 2

/** `dial|size|focusSlot|centre text|1,0,1,…` */
export const dialId = (present: readonly number[], focusSlot: number, text: string): string =>
  `dial|${present.length}|${focusSlot}|${text}|${present.join(',')}`
export const pinId = (letters: string, focus: boolean, approximate: boolean): string =>
  `pin|${letters}|${focus ? 1 : 0}|${approximate ? 1 : 0}`

export const alsoId = (letters: string): string => `also|${letters}`
/** From further out the squares would cover the atlas, so they are dots. */
export const ALSO_ZOOM = 12

export function drawIcon(id: string): ImageData | null {
  const [kind, ...parts] = id.split('|')
  if (kind === 'dial') return drawDial(parts)
  if (kind === 'pin') return drawPin(parts[0], parts[1] === '1', parts[2] === '1')
  if (kind === 'also') return drawAlso(parts[0])
  if (kind === 'own') return drawOwn()
  if (kind === 'change') return drawChange(parts[0])
  return null
}

function canvas(size: number): CanvasRenderingContext2D {
  const element = document.createElement('canvas')
  element.width = size * PIXEL_RATIO
  element.height = size * PIXEL_RATIO
  const context = element.getContext('2d', { willReadFrequently: true })!
  context.scale(PIXEL_RATIO, PIXEL_RATIO)
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  return context
}

const finish = (c: CanvasRenderingContext2D): ImageData => c.getImageData(0, 0, c.canvas.width, c.canvas.height)

function drawDial([, focusSlot, text, slots]: string[]): ImageData {
  const present = slots.split(',').map(Number)
  const count = Number(text)
  const size = Number.isFinite(count) ? Math.min(62, 38 + Math.sqrt(count) * 1.5) : 46
  const c = canvas(size)
  const mid = size / 2
  c.beginPath()
  c.arc(mid, mid, mid - 1, 0, 2 * Math.PI)
  c.fillStyle = '#fff'
  c.fill()
  c.lineWidth = 0.75
  c.strokeStyle = 'rgba(22,36,77,.35)'
  c.stroke()
  const radius = mid - 5.5
  present.forEach((here, slot) => {
    const [start, end] = slotAngles(slot, present.length)
    c.beginPath()
    c.arc(mid, mid, radius, start, end)
    c.lineWidth = here ? 6 : 1.5
    c.strokeStyle = slot === Number(focusSlot) ? FOCUS : here ? STEEL : FAINT
    c.stroke()
  })
  c.fillStyle = INK
  c.font = `650 ${text.length > 3 ? 10 : 12.5}px ${FONT}`
  c.fillText(text, mid, mid + 0.5)
  return finish(c)
}

function drawPin(letters: string, focus: boolean, approximate: boolean): ImageData {
  const size = 28
  const c = canvas(size)
  c.beginPath()
  c.arc(size / 2, size / 2, 11.5, 0, 2 * Math.PI)
  const colour = focus ? FOCUS : STEEL
  c.fillStyle = approximate ? '#fff' : colour
  c.fill()
  c.lineWidth = 2
  // A dashed, hollow pin marks a position known only to city level.
  if (approximate) c.setLineDash([3, 2.2])
  c.strokeStyle = approximate ? colour : '#fff'
  c.stroke()
  c.fillStyle = approximate ? colour : '#fff'
  c.font = `650 ${letters.length > 4 ? 7.5 : letters.length > 2 ? 9.5 : 11}px ${FONT}`
  c.fillText(letters, size / 2, size / 2 + 0.5)
  return finish(c)
}

/** A luxury house that also makes watches. Square and pale, because it is never counted. */
function drawAlso(letters: string): ImageData {
  const size = 22
  const c = canvas(size)
  c.beginPath()
  c.roundRect(2, 2, size - 4, size - 4, 3)
  c.fillStyle = '#fff'
  c.fill()
  c.lineWidth = 1.5
  c.strokeStyle = MUTED
  c.stroke()
  c.fillStyle = MUTED
  c.font = `650 ${letters.length > 1 ? 9.5 : 11}px ${FONT}`
  c.fillText(letters, size / 2, size / 2 + 0.5)
  return finish(c)
}

/** A city the focus brand is already in. Small, because it is context and not a finding. */
function drawOwn(): ImageData {
  const c = canvas(12)
  c.beginPath()
  c.arc(6, 6, 4, 0, 2 * Math.PI)
  c.fillStyle = FOCUS
  c.fill()
  c.lineWidth = 1.5
  c.strokeStyle = '#fff'
  c.stroke()
  return finish(c)
}

function drawChange(kind: string): ImageData {
  const size = 22
  const c = canvas(size)
  const mid = size / 2
  c.beginPath()
  c.arc(mid, mid, 8.5, 0, 2 * Math.PI)
  c.fillStyle = kind === 'opened' ? STEEL : '#fff'
  c.fill()
  c.lineWidth = 2
  c.strokeStyle = kind === 'closed' ? FOCUS : kind === 'opened' ? '#fff' : INK
  c.stroke()
  c.strokeStyle = kind === 'opened' ? '#fff' : kind === 'closed' ? FOCUS : INK
  c.beginPath()
  if (kind === 'closed') { c.moveTo(mid - 3, mid - 3); c.lineTo(mid + 3, mid + 3); c.moveTo(mid + 3, mid - 3); c.lineTo(mid - 3, mid + 3) }
  else if (kind === 'opened') { c.moveTo(mid - 4, mid); c.lineTo(mid + 4, mid); c.moveTo(mid, mid - 4); c.lineTo(mid, mid + 4) }
  else { c.moveTo(mid - 4, mid); c.lineTo(mid + 4, mid); c.lineTo(mid + 1, mid - 3); c.moveTo(mid + 4, mid); c.lineTo(mid + 1, mid + 3) }
  c.stroke()
  return finish(c)
}
