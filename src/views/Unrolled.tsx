import { useMemo, useState } from 'react'
import { distanceKm } from '../core/geo.ts'
import { monogram } from '../core/dial.ts'
import { walk } from '../core/streets.ts'
import type { City } from '../core/cities.ts'
import type { Place } from '../core/types.ts'

interface Strip { street: City; metres: number; stops: Array<{ at: number; places: Place[] }> }
const SORTS = [['long', 'Longest'], ['dense', 'Tightest'], ['full', 'Most shops']] as const
type Sort = (typeof SORTS)[number][0]

/**
 * Every street pulled straight along its walk and drawn to one scale, so that they can be compared like rulers.
 * Without `onOpen` it is a picture: no order to choose and no street to open.
 */
export function Unrolled({ streets, total = streets.length, focus, open = null, onOpen }: { streets: City[]; total?: number; focus: string; open?: string | null; onOpen?: (street: City) => void }) {
  const Row = onOpen ? 'button' : 'div'
  const [sort, setSort] = useState<Sort>('long')
  const strips = useMemo(() => streets.map((street): Strip => {
    const { order } = walk(street.places)
    let at = 0
    const stops: Strip['stops'] = []
    order.forEach((place, i) => {
      if (i) at += distanceKm(order[i - 1].at, place.at) * 1000
      const last = stops.at(-1)
      // Doors closer than the width of a letter share one spot and stack.
      if (last && at - last.at < 14) last.places.push(place)
      else stops.push({ at, places: [place] })
    })
    return { street, metres: at, stops }
  }), [streets])
  const sorted = useMemo(() => strips.toSorted((a, b) => (sort === 'long' ? b.metres - a.metres
    : sort === 'full' ? b.street.places.length - a.street.places.length || a.metres - b.metres
      : a.metres / a.street.places.length - b.metres / b.street.places.length) || a.street.label.localeCompare(b.street.label)), [strips, sort])
  const max = Math.ceil(Math.max(100, ...strips.map((s) => s.metres)) / 100) * 100
  const x = (metres: number) => `${(metres / max) * 100}%`
  const ticks = Array.from({ length: max / 100 + 1 }, (_, i) => i * 100)
  return (
    <div className="unrolled" data-testid="unrolled">
      <header>
        <h2>{streets.length < total ? `The ${streets.length} longest of ${total} streets` : `${streets.length} streets, pulled straight`}</h2>
        <p>Each line is one street along its walk, all at the same scale. A disc is a shop. Discs stack when the doors are within 14 m.</p>
        {onOpen && <div className="segmented" role="group" aria-label="Order">{SORTS.map(([id, label]) => <button key={id} aria-pressed={sort === id} onClick={() => setSort(id)}>{label}</button>)}</div>}
      </header>
      <div className="ruler" aria-hidden="true"><span /><span className="track">{ticks.map((t) => <i key={t} style={{ insetInlineStart: x(t) }}>{t % 200 === 0 ? (t ? `${t} m` : '0') : ''}</i>)}</span></div>
      <ol>
        {sorted.map(({ street, metres, stops }) => (
          <li key={street.key}>
            <Row {...(onOpen && { 'aria-pressed': open === street.key, onClick: () => onOpen(street) })} style={{ minBlockSize: `${Math.max(2.4, 0.7 + 1.45 * Math.max(...stops.map((s) => s.places.length)))}rem` }}>
              <span className="who"><strong>{street.label}</strong><small>{street.town && street.town !== street.label ? street.town : street.country}</small></span>
              <span className="track">
                <span className="line" style={{ inlineSize: x(metres) }} />
                {stops.map((s) => (
                  <span key={s.at} className="stack" style={{ insetInlineStart: x(s.at) }}>
                    {s.places.map((p) => <b key={p.id} className={p.brand === focus ? 'focus' : ''} title={p.brand}>{monogram(p.brand)}</b>)}
                  </span>
                ))}
                <em style={{ insetInlineStart: `calc(${x(metres)} + 1.1rem)` }}>{Math.round(metres)} m</em>
              </span>
            </Row>
          </li>
        ))}
      </ol>
    </div>
  )
}
