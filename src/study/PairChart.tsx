import type { Colocation } from '../core/colocation.ts'
import { holm } from '../core/colocation.ts'
import { pairName, VERDICT, verdicts } from './words.ts'

/** One row per pair: the band is what chance gives, the dot is the real street. */
export function PairChart({ result, max, chosen, onChoose }: { result: Colocation; max: number; chosen: number; onChoose: (i: number) => void }) {
  const found = verdicts(result)
  const at = (value: number) => `${(value / max) * 100}%`
  return (
    <ul className="pairs">
      {result.pairs.map((p, i) => (
        <li key={pairName(p)}>
          <button aria-pressed={chosen === i} onClick={() => onChoose(i)}>
            <span className="name">{p.pair[0]}<br />{p.pair[1]}</span>
            <span className="track" aria-hidden="true">
              <i className="band" style={{ insetInlineStart: at(p.low), inlineSize: at(p.high - p.low) }} />
              <i className="mean" style={{ insetInlineStart: at(p.expected) }} />
              <i className={`dot ${found[i]}`} style={{ insetInlineStart: at(p.observed) }} />
            </span>
            <span className="read"><b>{p.observed}</b> against {Math.round(p.expected)} by chance<small className={found[i]}>{VERDICT[found[i]]}</small></span>
          </button>
        </li>
      ))}
    </ul>
  )
}

/** Every deal of one pair, stacked by its count. */
export function DealChart({ result, index }: { result: Colocation; index: number }) {
  const p = result.pairs[index]
  const { from, counts } = p.histogram
  const low = Math.min(from, p.observed) - 4
  const high = Math.max(from + counts.length - 1, p.observed) + 4
  const peak = Math.max(...counts)
  const [W, H] = [640, 190]
  const x = (value: number) => ((value - low) / (high - low + 1)) * W
  const beyond = p.observed > p.expected ? counts.reduce((n, c, i) => n + (from + i >= p.observed ? c : 0), 0) : counts.reduce((n, c, i) => n + (from + i <= p.observed ? c : 0), 0)
  const side = p.observed > p.expected ? 'or more' : 'or fewer'
  const chance = (value: number) => (value < 0.001 ? 'under 0.001' : value.toFixed(3))
  const fair = holm(result.pairs.map((x) => x.p))[index]
  const step = Math.max(5, Math.ceil((high - low) / 6 / 10) * 10)
  const ticks = Array.from({ length: Math.floor(high / step) - Math.ceil(low / step) + 1 }, (_, i) => (Math.ceil(low / step) + i) * step).filter((t) => x(t + 0.5) > 24 && x(t + 0.5) < W - 24)
  const left = x(p.observed) > W * 0.6
  return (
    <figure className="deals">
      <figcaption>{pairName(p)}: {beyond === 0 ? 'none' : beyond.toLocaleString('en')} of {result.deals.toLocaleString('en')} deals gave {p.observed} {side}. <small>p = {chance(p.p)}, or {chance(fair)} after the correction for {result.pairs.length} pairs.</small></figcaption>
      <svg viewBox={`0 -26 ${W} ${H + 72}`} role="img" aria-label={`The deals run from ${from} to ${from + counts.length - 1} shops. The real count is ${p.observed}.`}>
        {counts.map((c, i) => c > 0 && <rect key={i} x={x(from + i) + 0.5} width={Math.max(1, x(1 + low) - 1)} y={H - (c / peak) * (H - 10)} height={(c / peak) * (H - 10)} />)}
        <line className="base" x1="0" x2={W} y1={H} y2={H} />
        <line className="real" x1={x(p.observed + 0.5)} x2={x(p.observed + 0.5)} y1="-8" y2={H} />
        <text className="real" x={x(p.observed + 0.5) + (left ? -7 : 7)} y="4" textAnchor={left ? 'end' : 'start'}>Real: {p.observed}</text>
        <text x={W / 2} y={H + 41} textAnchor="middle">Shops next to the other brand, in each deal</text>
        {ticks.map((t) => <text key={t} x={x(t + 0.5)} y={H + 19} textAnchor="middle">{t}</text>)}
      </svg>
    </figure>
  )
}
