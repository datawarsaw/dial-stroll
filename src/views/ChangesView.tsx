import type { ChangeReport } from '../core/changes.ts'
import type { Place } from '../core/types.ts'
import { count, percent } from '../ui/format.ts'

const ORDER = { opened: 0, closed: 1, moved: 2 } as const
/** Keeps a date on one line. */
const solid = (date: string) => date.replaceAll('-', '\u2011')
const SYMBOL = { opened: '+', closed: '×', moved: '→' } as const

interface Props {
  report: ChangeReport | null
  /** The brands and dates of the bundled comparison. A brand outside it has no earlier list. */
  span?: { brands: string[]; from: string; to: string }
  loading?: boolean
  focus: string; onPlace: (place: Place) => void; onAdd: () => void; onExample?: () => void
}

export function ChangesView({ report, span: bundled, loading, focus, onPlace, onAdd, onExample }: Props) {
  if (loading) return <p className="note">Loading the earlier list</p>
  if (!report) {
    return (
      <>
        <p className="lead">Compare two dates</p>
        <p className="note">Add an earlier snapshot of the same places to see which records were added, removed or moved. Places are matched by ID.</p>
        <button className="button" onClick={onAdd}>Add an earlier snapshot</button>
        {onExample && <p><button className="link" onClick={onExample}>See it with an invented example</button></p>}
      </>
    )
  }
  const total = { opened: 0, closed: 0, moved: 0 }
  for (const { kind } of report.changes) total[kind] += 1
  const compared = !bundled || bundled.brands.includes(focus)
  const own = report.changes.filter((c) => !compared || c.place.brand === focus)
    .sort((a, b) => ORDER[a.kind] - ORDER[b.kind] || a.place.country.localeCompare(b.place.country) || a.place.city.localeCompare(b.place.city))
  const span = Math.max(1, ...report.brands.flatMap((b) => [b.opened, b.closed]))
  return (
    <>
      <p className="lead" data-testid="changes">{total.opened} added, {total.closed} removed, {total.moved} moved</p>
      {bundled && <p>{bundled.brands.join(' and ')}, {solid(bundled.from)} to {solid(bundled.to)}. The other brands have no earlier list yet.</p>}
      <p className="note">The difference between two snapshots. A place can drop out of a file without closing, so check before you call it a closure. A move can be a corrected position.</p>
      {report.matched < 0.5 && <p className="warn">Only {percent(report.matched)} of the earlier places appear in the later file. These may be two different sets of places.</p>}
      {report.byPosition > 0 && <p className="note">{count(report.byPosition, 'place')} got a new ID and {report.byPosition === 1 ? 'was' : 'were'} recognised by brand and position.</p>}
      {report.doubtful.length > 0 && <p className="warn">More than half of the places are gone for {report.doubtful.join(', ')}. Check that both files cover the same places before you read this as closures.</p>}
      <section>
        <h2>By brand</h2>
        <table className="diverging">
          <thead><tr><th>Brand</th><th>Removed</th><th>Added</th><th>Net</th></tr></thead>
          <tbody>
            {report.brands.map((b) => (
              <tr key={b.brand} className={b.brand === focus ? 'active' : ''}>
                <th>{b.brand}</th>
                <td><span>{b.closed}</span><i className="closed" hidden={b.closed === 0} style={{ inlineSize: `${(b.closed / span) * 3.2}rem` }} /></td>
                <td><i className="opened" hidden={b.opened === 0} style={{ inlineSize: `${(b.opened / span) * 3.2}rem` }} /><span>{b.opened}</span></td>
                <td>{b.net > 0 ? `+${b.net}` : b.net < 0 ? `−${-b.net}` : '0'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section>
        <h2>{compared ? focus : 'Every change'}</h2>
        {own.length === 0 && <p className="note">No change for {focus}.</p>}
        <ul className="rows compact">
          {own.map(({ kind, place }) => (
            <li key={`${kind}${place.id}`}>
              <button onClick={() => onPlace(place)}>
                <i className={`symbol ${kind}`} aria-hidden="true">{SYMBOL[kind]}</i>
                <span><strong>{place.name}</strong><small>{kind === 'opened' ? 'Added' : kind === 'closed' ? 'Removed' : 'Moved'}, {[place.city, place.country].filter(Boolean).join(', ') || place.address}</small></span>
              </button>
            </li>
          ))}
        </ul>
        {compared && <p className="note">{count(report.changes.length, 'change')} across all brands on the map.</p>}
      </section>
    </>
  )
}
