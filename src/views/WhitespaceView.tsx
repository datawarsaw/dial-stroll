import type { DialPlan } from '../core/dial.ts'
import type { Backtest, Candidate } from '../core/whitespace.ts'
import { MIN_BACKTEST_CITIES } from '../core/whitespace.ts'
import { toCsv } from '../core/importer.ts'
import { Dial } from '../ui/Dial.tsx'
import { count, download, percent } from '../ui/format.ts'

export const LISTED = 40

interface Props {
  focus: string
  brands: string[]
  plan: DialPlan
  candidates: Candidate[]
  backtest: Backtest | null
  minBrands: number
  /** Places of the focus brand with no city, out of all it has. */
  cityless: number
  total: number
  selected: string | null
  onMinBrands: (value: number) => void
  onSelect: (candidate: Candidate) => void
  onTry: (candidate: Candidate) => void
}

/** Says in words what the backtest shows, without rounding a weak result up. */
export function verdict({ auc, baselineAuc }: Backtest): string {
  if (auc < 0.45) return 'The ranking points the wrong way for this brand. It tends to be where its usual neighbours are not.'
  if (auc < 0.6) return 'The ranking is close to chance for this brand. Read it as a list, not as advice.'
  const lead = auc - baselineAuc
  const strength = auc >= 0.8 ? 'The ranking tells the two groups apart well.' : 'The ranking carries some signal.'
  if (lead < -0.03) return `${strength} But simply counting the brands in a city does better, so trust the count.`
  return lead > 0.03
    ? `${strength} It does better than counting brands.`
    : `${strength} Simply counting the brands in a city does about as well.`
}

export function WhitespaceView({ focus, brands, plan, candidates, backtest, minBrands, cityless, total, selected, onMinBrands, onSelect, onTry }: Props) {
  const save = () => download('white-space.csv', toCsv([
    ['rank', 'city', 'country', 'fit', 'competing brands', 'competing places', 'brands present', 'longitude', 'latitude'],
    ...candidates.map((c, i) => [i + 1, c.city.label, c.city.country, c.fit.toFixed(3), c.competingBrands, c.competitors,
      c.reasons.map((r) => r.brand).join('; '), c.city.at[0].toFixed(5), c.city.at[1].toFixed(5)]),
  ]), 'text/csv')
  return (
    <>
      <p className="lead" data-testid="gaps">{count(candidates.length, 'city', 'cities')} without {focus}</p>
      <p className="note">
        Fit is the share of the brands usually found beside {focus} that a city already has. The closer the overlap, the more a brand counts.
        A gap means the dataset lists no place there. It is not proof of absence, and it says nothing about demand.
      </p>
      {cityless > total * 0.05 && <p className="warn">{cityless} of {total} {focus} places have no city in the file, so some of these gaps may not be real.</p>}
      <label className="slider">
        <span>At least {count(minBrands, 'competing brand')}</span>
        <input type="range" name="min-brands" min={1} max={Math.max(1, brands.length - 1)} value={minBrands} onChange={(e) => onMinBrands(Number(e.target.value))} />
      </label>

      <section className="check" data-testid="backtest">
        <h2>Does this ranking work?</h2>
        {backtest ? (
          <>
            <p>{verdict(backtest)}</p>
            <dl>
              <div><dt>Fit</dt><dd>{backtest.auc.toFixed(2)}</dd></div>
              <div><dt>Counting brands</dt><dd>{backtest.baselineAuc.toFixed(2)}</dd></div>
              <div><dt>Coin toss</dt><dd>0.50</dd></div>
            </dl>
            <p className="note">
              Test: take one of the {backtest.present} cities with {focus} and one of the {backtest.absent} without it, hide both, and score them
              from all the others. The figure is how often the city with {focus} scores higher.
            </p>
          </>
        ) : <p>Too little data to test. {focus} needs to be present in at least {MIN_BACKTEST_CITIES} cities and absent from as many.</p>}
      </section>

      <section>
        <header><h2>Best fit first</h2>{candidates.length > 0 && <button className="link" onClick={save}>Save as CSV</button>}</header>
        {candidates.length === 0 && <p className="note">No city passes these filters. Lower the number of competing brands or clear the country.</p>}
        <ol className="rows">
          {candidates.slice(0, LISTED).map((c) => (
            <li key={c.city.key} className={selected === c.city.key ? 'open' : ''}>
              <button onClick={() => onSelect(c)} aria-expanded={selected === c.city.key}>
                <Dial present={new Set(c.city.counts.keys())} plan={plan} focus={focus} />
                <span><strong>{c.city.label}</strong><small>{c.city.country}</small></span>
                <b>{percent(c.fit)}</b>
              </button>
              {selected === c.city.key && (
                <div className="why">
                  <p>
                    {count(c.competitors, 'place')} from {count(c.competingBrands, 'brand')}. Strongest reasons:{' '}
                    {c.reasons.slice(0, 3).map((r) => r.brand).join(', ')}.
                  </p>
                  <button className="button" onClick={() => onTry(c)}>Try a site here</button>
                </div>
              )}
            </li>
          ))}
        </ol>
        {candidates.length > LISTED && <p className="note">The first {LISTED} are listed. The CSV has all {candidates.length}.</p>}
      </section>
    </>
  )
}
