/** Draws map symbols on demand. The id of a symbol is its full description. */
import { slotAngles } from '../core/dial.ts'
import { LOOK } from '../theme.ts'

export const INK = LOOK.ink
export const STEEL = LOOK.steel
export const FOCUS = LOOK.focus
export const MUTED = LOOK.soft
const FAINT = LOOK.faint
const FONT = '"Archivo Variable", Arial, sans-serif'
export const PIXEL_RATIO = 2

/** `dial|size|focusSlot|centre text|3,0,1,…`: how much of the ring's crowd each brand is, from 0 (absent) to LEVELS. */
export const LEVELS = 6
/** Presence alone, for rings that say who is here and not how many. */
const PRESENT = 3
export const dialId = (present: readonly number[], focusSlot: number, text: string): string =>
  `dial|${present.length}|${focusSlot}|${text}|${present.map((n) => n * PRESENT).join(',')}`
export const pinId = (letters: string, focus: boolean, approximate: boolean): string =>
  `pin|${letters}|${focus ? 1 : 0}|${approximate ? 1 : 0}`

/** Dashed when nobody has checked the shop. */
export const alsoId = (letters: string, unchecked = false): string => `also|${letters}|${unchecked ? 1 : 0}`
/** From further out the squares would cover the atlas, so they are dots. */
export const ALSO_ZOOM = 12

export function drawIcon(id: string): ImageData | null {
  const [kind, ...parts] = id.split('|')
  if (kind === 'dial') return drawDial(parts)
  if (kind === 'pin') return drawPin(parts[0], parts[1] === '1', parts[2] === '1')
  if (kind === 'also') return drawAlso(parts[0], parts[1] === '1')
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

/** A brand's arc grows inwards from the rim with its share, so a glance tells who leads and who is missing. */
function drawDial([, focusSlot, text, slots]: string[]): ImageData {
  const levels = slots.split(',').map(Number)
  const count = Number(text)
  const size = Number.isFinite(count) ? Math.min(96, 30 + Math.sqrt(count) * 3.7) : 46
  const c = canvas(size)
  const mid = size / 2
  c.beginPath()
  c.arc(mid, mid, mid - 1, 0, 2 * Math.PI)
  c.fillStyle = '#fff'
  c.fill()
  c.lineWidth = 0.75
  c.globalAlpha = 0.4
  c.strokeStyle = INK
  c.stroke()
  c.globalAlpha = 1
  const rim = mid - 3
  // The number keeps its room in the middle whatever the shares are.
  const room = Math.max(4, rim - (text.length * 4 + 5.5))
  levels.forEach((level, slot) => {
    const [start, end] = slotAngles(slot, levels.length)
    const thick = level ? 2.5 + (room - 2.5) * (level / LEVELS) : 1.25
    c.beginPath()
    c.arc(mid, mid, rim - thick / 2, start, end)
    c.lineWidth = thick
    c.strokeStyle = !level ? FAINT : slot === Number(focusSlot) ? FOCUS : STEEL
    c.stroke()
  })
  c.fillStyle = INK
  c.font = `700 ${Math.min(19, 11 + size / 18)}px ${FONT}`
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
function drawAlso(letters: string, unchecked: boolean): ImageData {
  const size = 22
  const c = canvas(size)
  c.beginPath()
  c.roundRect(2, 2, size - 4, size - 4, 3)
  c.fillStyle = '#fff'
  c.fill()
  c.lineWidth = 1.5
  if (unchecked) c.setLineDash([2.6, 2])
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
