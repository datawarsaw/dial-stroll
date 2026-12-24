import type { DialPlan } from '../core/dial.ts'
import type { Candidate, RankingTest } from '../core/whitespace.ts'
import { MIN_TEST_CITIES } from '../core/whitespace.ts'
import { toCsv } from '../core/importer.ts'
import { Dial } from '../ui/Dial.tsx'
import { count, download, percent } from '../ui/format.ts'
import { whereabouts, WORDS, type Unit } from '../ui/units.ts'

export const LISTED = 40

interface Props {
  focus: string
  unit: Unit
  brands: string[]
  plan: DialPlan
  candidates: Candidate[]
  test: RankingTest | null
  minBrands: number
  /** Places of the focus brand with no city, out of all it has. */
  cityless: number
  total: number
  selected: string | null
  onMinBrands: (value: number) => void
  onSelect: (candidate: Candidate) => void
  onTry: (candidate: Candidate) => void
}

/** Says in words what the test shows, without rounding a weak result up. */
export function verdict(auc: number, focus: string, many: string): string {
  if (auc < 0.45) return `No. ${focus} tends to be where competitors are few, so many competitors is not a sign of a gap.`
  if (auc < 0.6) return `Hardly. ${focus} does not follow its competitors, so this is a list and not advice.`
  if (auc < 0.75) return `Somewhat. ${focus} leans towards ${many} with many competitors, with plenty of exceptions.`
  return `Yes. ${focus} is mostly where its competitors are, so a gap high on this list is unusual.`
}

export function WhitespaceView({ focus, unit, brands, plan, candidates, test, minBrands, cityless, total, selected, onMinBrands, onSelect, onTry }: Props) {
  const [one, many] = WORDS[unit]
  const unsure = candidates.filter((c) => c.unsure).length
  const save = () => download('white-space.csv', toCsv([
    ['rank', one, 'where', 'competing brands', 'competing places', 'may be here', 'brands present', 'longitude', 'latitude'],
    ...candidates.map((c, i) => [i + 1, c.city.label, whereabouts(c.city), c.competingBrands, c.competitors, c.unsure ? 'yes' : 'no',
      [...c.city.counts.keys()].sort((a, b) => a.localeCompare(b)).join('; '), c.city.at[0].toFixed(5), c.city.at[1].toFixed(5)]),
  ]), 'text/csv')
  return (
    <>
      <p className="lead" data-testid="gaps">{count(candidates.length, one, many)} without {focus}</p>
      <p className="note">
        The {many} with the most competing brands come first. A gap means the file lists no {focus} there. It is not proof of
        absence, and it says nothing about demand.
      </p>
      {cityless > total * 0.05 && <p className="warn">{cityless} of {total} {focus} places have no city in the file, so some of these gaps may not be real.</p>}
      {unsure > 0 && <p className="warn">In {count(unsure, 'of these streets', 'of these streets')}, {focus} may be present after all: the file puts it in the city without saying where. They are marked.</p>}
      <label className="slider">
        <span>At least {count(minBrands, 'competing brand')}</span>
        <input type="range" name="min-brands" min={1} max={Math.max(1, brands.length - 1)} value={minBrands} onChange={(e) => onMinBrands(Number(e.target.value))} />
      </label>

      <section className="check" data-testid="ranking-test">
        <h2>Does this order mean anything?</h2>
        {test ? (
          <>
            <p>{test.allTied ? `No. All ${many} compared have the same number of competing brands, so the order cannot tell them apart.` : verdict(test.auc, focus, many)}</p>
            {!test.allTied && <p className="note">
              Take one of the {test.present} {many} with {focus} and one of the {test.absent} without it. The one with {focus} has
              more competing brands <b>{percent(test.auc)}</b> of the time, counting ties as half. A coin toss would give 50%.
            </p>}
          </>
        ) : <p>Too little data to tell. {focus} needs to be present in at least {MIN_TEST_CITIES} {many} and absent from as many.</p>}
      </section>

      <section>
        <header><h2>Most competitors first</h2>{candidates.length > 0 && <button className="link" onClick={save}>Save as CSV</button>}</header>
        {candidates.length === 0 && <p className="note">No {one} passes these filters. Lower the number of competing brands or clear the country.</p>}
        <ol className="rows">
          {candidates.slice(0, LISTED).map((c) => (
            <li key={c.city.key} className={selected === c.city.key ? 'open' : ''}>
              <button onClick={() => onSelect(c)} aria-expanded={selected === c.city.key}>
                <Dial present={new Set(c.city.counts.keys())} plan={plan} focus={focus}>{String(c.competingBrands)}</Dial>
                <span><strong>{c.city.label}</strong><small>{whereabouts(c.city)}{c.unsure && <em>{focus} may be here</em>}</small></span>
                <small>{count(c.competitors, 'place')}</small>
              </button>
              {selected === c.city.key && (
                <div className="why">
                  <p>{[...c.city.counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([brand, n]) => (n > 1 ? `${brand} (${n})` : brand)).join(', ')}</p>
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
