import type { ChangeReport } from '../core/changes.ts'
import type { Place } from '../core/types.ts'
import { count, percent } from '../ui/format.ts'

const SYMBOL = { opened: '+', closed: '×', moved: '→' } as const

interface Props { report: ChangeReport | null; focus: string; onPlace: (place: Place) => void; onAdd: () => void; onExample?: () => void }

export function ChangesView({ report, focus, onPlace, onAdd, onExample }: Props) {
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
  const own = report.changes.filter((c) => c.place.brand === focus)
  const span = Math.max(1, ...report.brands.flatMap((b) => [b.opened, b.closed]))
  return (
    <>
      <p className="lead" data-testid="changes">{total.opened} added, {total.closed} removed, {total.moved} moved</p>
      <p className="note">The difference between two snapshots. A place can drop out of a file without closing, so check before you call it a closure.</p>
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
        <h2>{focus}</h2>
        {own.length === 0 && <p className="note">No change for {focus}.</p>}
        <ul className="rows compact">
          {own.map(({ kind, place }) => (
            <li key={`${kind}${place.id}`}>
              <button onClick={() => onPlace(place)}>
                <i className={`symbol ${kind}`} aria-hidden="true">{SYMBOL[kind]}</i>
                <span><strong>{place.name}</strong><small>{kind === 'opened' ? 'Added' : kind === 'closed' ? 'Removed' : 'Moved'}, {place.address || [place.city, place.country].filter(Boolean).join(', ')}</small></span>
              </button>
            </li>
          ))}
        </ul>
        <p className="note">{count(report.changes.length, 'change')} across all brands on the map.</p>
      </section>
    </>
  )
}
