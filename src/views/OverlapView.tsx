import { useState, type KeyboardEvent } from 'react'
import { closestBrand, orderBySimilarity, similarity, type Affinity } from '../core/affinity.ts'
import type { City } from '../core/cities.ts'
import { monogram } from '../core/dial.ts'
import { count, percent } from '../ui/format.ts'
import { WORDS, type Unit } from '../ui/units.ts'
import type { Place } from '../core/types.ts'
import { Neighbours } from './Neighbours.tsx'

interface Props {
  affinity: Affinity
  focus: string
  unit: Unit
  pair: [string, string] | null
  cities: City[]
  places: readonly Place[]
  onPair: (pair: [string, string]) => void
  onCity: (city: City) => void
}

/** More rows than this cannot be read or tapped, so the widest networks are shown. */
const SHOWN = 24
/** With more brands no single pair can pass the correction for trying them all, and with more places the test takes too long. */
const PAIRED = 10
const TESTED = 5000

export function OverlapView({ affinity: all, focus, unit, pair, cities, places, onPair, onCity }: Props) {
  // One tab stop for the whole matrix. Arrow keys move inside it.
  const [cell, setCell] = useState<[number, number]>([0, 1])
  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[event.key]
    if (!step) return
    event.preventDefault()
    let [row, column] = [cell[0] + step[0], cell[1] + step[1]]
    // The diagonal holds no button, so step over it.
    if (row === column) { row += step[0]; column += step[1] }
    if (Math.min(row, column) < 0 || Math.max(row, column) >= order.length) return
    setCell([row, column])
    event.currentTarget.querySelector<HTMLElement>(`[data-cell="${row},${column}"]`)?.focus()
  }
  const total = all.brands.length
  const nearest = closestBrand(all, focus)
  // Always shown, however small: your brand, its nearest neighbour and the pair being looked at.
  const first = new Set([focus, nearest, ...(pair ?? [])])
  const kept = total <= SHOWN ? all.brands.map((_, i) => i)
    : all.brands.map((_, i) => i).sort((x, y) => Number(first.has(all.brands[y])) - Number(first.has(all.brands[x])) || all.reach[y] - all.reach[x]).slice(0, SHOWN)
  const affinity: Affinity = { brands: kept.map((i) => all.brands[i]), reach: kept.map((i) => all.reach[i]), shared: kept.map((i) => kept.map((j) => all.shared[i][j])) }
  const { brands } = affinity
  const f = Math.max(0, brands.indexOf(focus))
  const order = orderBySimilarity(affinity, f)
  const max = Math.max(0.01, ...order.flatMap((a) => order.filter((b) => b !== a).map((b) => similarity(affinity, a, b))))
  const [one, many] = WORDS[unit]
  const [a, b] = pair ?? [focus, nearest ?? focus]
  const shared = cities.filter((c) => c.counts.has(a) && c.counts.has(b))
  const onlyA = cities.filter((c) => c.counts.has(a) && !c.counts.has(b)).length
  const onlyB = cities.filter((c) => !c.counts.has(a) && c.counts.has(b)).length
  if (brands.length < 2) return <p className="note">This view compares brands. The dataset has only one.</p>
  return (
    <>
      <p className="lead">{nearest ? `${focus} overlaps most with ${nearest}` : `${focus} shares no ${one} with another brand here`}</p>
      <p className="note">Each square is the number of {many} two brands share, divided by the {many} either is in. Darker means they turn up together more. Pick a square to see those {many}.{total > SHOWN && ` The ${SHOWN} brands in the most ${many} are shown, out of ${total}.`}</p>
      <div className="matrix" role="grid" onKeyDown={move} aria-label={`Shared ${many} by pair of brands`} style={{ gridTemplateColumns: `minmax(4.5rem,auto) repeat(${order.length}, minmax(24px, 1fr))` }}>
        <div role="row">
          <span role="columnheader" className="corner">Brand</span>
          {order.map((c) => <span role="columnheader" key={c} title={brands[c]} aria-label={brands[c]} className={c === f ? 'focus' : ''}>{monogram(brands[c])}</span>)}
        </div>
        {order.map((r, row) => (
          <div role="row" key={r}>
            <span role="rowheader" className={r === f ? 'focus' : ''}>{brands[r]}</span>
            {order.map((c, column) => {
              const value = similarity(affinity, r, c)
              const active = (brands[r] === a && brands[c] === b) || (brands[r] === b && brands[c] === a)
              const text = `${brands[r]} and ${brands[c]}: ${percent(value)}, ${count(affinity.shared[r][c], `shared ${one}`, `shared ${many}`)}`
              return r === c ? <span role="gridcell" key={c} className="self" /> : (
                <span role="gridcell" key={c}>
                  <button title={text} aria-label={text} aria-pressed={active} data-cell={`${row},${column}`}
                    tabIndex={cell[0] === row && cell[1] === column ? 0 : -1} onClick={() => { setCell([row, column]); onPair([brands[r], brands[c]]) }}
                    style={{ backgroundColor: `color-mix(in oklab, #1f369b ${Math.round((value / max) * 100)}%, #e3e9f6)` }} />
                </span>
              )
            })}
          </div>
        ))}
      </div>
      <section data-testid="pair">
        <h2>{a} and {b}</h2>
        <dl>
          <div><dt>Both</dt><dd>{shared.length}</dd></div>
          <div><dt>Only {a}</dt><dd>{onlyA}</dd></div>
          <div><dt>Only {b}</dt><dd>{onlyB}</dd></div>
        </dl>
        {total <= PAIRED && places.length <= TESTED && <Neighbours places={places} pair={[a, b]} />}
        <ul className="chips">
          {shared.slice(0, 24).map((c) => <li key={c.key}><button onClick={() => onCity(c)}>{c.town && c.town !== c.label ? `${c.label}, ${c.town}` : c.label}</button></li>)}
        </ul>
        {shared.length > 24 && <p className="note">And {shared.length - 24} more on the map.</p>}
      </section>
    </>
  )
}
