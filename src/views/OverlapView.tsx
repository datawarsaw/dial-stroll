import { orderBySimilarity, similarity, type Affinity } from '../core/affinity.ts'
import type { City } from '../core/cities.ts'
import { monogram } from '../core/dial.ts'
import { count, percent } from '../ui/format.ts'

interface Props {
  affinity: Affinity
  focus: string
  pair: [string, string] | null
  cities: City[]
  onPair: (pair: [string, string]) => void
  onCity: (city: City) => void
}

/** More rows than this cannot be read or tapped, so the widest networks are shown. */
const SHOWN = 24

export function OverlapView({ affinity: all, focus, pair, cities, onPair, onCity }: Props) {
  const total = all.brands.length
  const kept = total <= SHOWN ? all.brands.map((_, i) => i)
    : all.brands.map((_, i) => i).sort((x, y) => Number(all.brands[y] === focus) - Number(all.brands[x] === focus) || all.reach[y] - all.reach[x]).slice(0, SHOWN)
  const affinity: Affinity = { brands: kept.map((i) => all.brands[i]), reach: kept.map((i) => all.reach[i]), shared: kept.map((i) => kept.map((j) => all.shared[i][j])) }
  const { brands } = affinity
  const f = Math.max(0, brands.indexOf(focus))
  const order = orderBySimilarity(affinity, f)
  const max = Math.max(0.01, ...order.flatMap((a) => order.filter((b) => b !== a).map((b) => similarity(affinity, a, b))))
  const closest = order.filter((b) => b !== f).sort((a, b) => similarity(affinity, f, b) - similarity(affinity, f, a))
  const [a, b] = pair ?? [focus, brands[closest[0]]]
  const shared = cities.filter((c) => c.counts.has(a) && c.counts.has(b))
  const onlyA = cities.filter((c) => c.counts.has(a) && !c.counts.has(b)).length
  const onlyB = cities.filter((c) => !c.counts.has(a) && c.counts.has(b)).length
  if (brands.length < 2) return <p className="note">This view compares brands. The dataset has only one.</p>
  return (
    <>
      <p className="lead">{focus} overlaps most with {brands[closest[0]]}</p>
      <p className="note">Each square is the number of cities two brands share, divided by the cities either is in. Darker means they turn up together more. Pick a square to see those cities.{total > SHOWN && ` The ${SHOWN} brands in the most cities are shown, out of ${total}.`}</p>
      <div className="matrix" role="grid" aria-label="Shared cities by pair of brands" style={{ gridTemplateColumns: `minmax(4.5rem,auto) repeat(${order.length}, minmax(24px, 1fr))` }}>
        <div role="row">
          <span role="columnheader" className="corner">Brand</span>
          {order.map((c) => <span role="columnheader" key={c} title={brands[c]} aria-label={brands[c]} className={c === f ? 'focus' : ''}>{monogram(brands[c])}</span>)}
        </div>
        {order.map((r) => (
          <div role="row" key={r}>
            <span role="rowheader" className={r === f ? 'focus' : ''}>{brands[r]}</span>
            {order.map((c) => {
              const value = similarity(affinity, r, c)
              const active = (brands[r] === a && brands[c] === b) || (brands[r] === b && brands[c] === a)
              const text = `${brands[r]} and ${brands[c]}: ${percent(value)}, ${count(affinity.shared[r][c], 'shared city', 'shared cities')}`
              return r === c ? <span role="gridcell" key={c} className="self" /> : (
                <span role="gridcell" key={c}>
                  <button title={text} aria-label={text} aria-pressed={active} onClick={() => onPair([brands[r], brands[c]])}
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
        <ul className="chips">
          {shared.slice(0, 24).map((c) => <li key={c.key}><button onClick={() => onCity(c)}>{c.label}</button></li>)}
        </ul>
        {shared.length > 24 && <p className="note">And {shared.length - 24} more on the map.</p>}
      </section>
    </>
  )
}
