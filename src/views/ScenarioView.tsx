import type { SiteReport } from '../core/scenario.ts'
import type { LngLat } from '../core/types.ts'
import { count, km, percent } from '../ui/format.ts'

export const RADII = [1, 3, 5, 10, 25] as const
export interface Site { id: number; label: string; at: LngLat }

interface Props {
  focus: string
  sites: Array<Site & { report: SiteReport }>
  active: number | null
  radius: number
  placing: boolean
  onRadius: (km: number) => void
  onPlace: () => void
  onActive: (id: number) => void
  onRemove: (id: number) => void
}

export function ScenarioView({ focus, sites, active, radius, placing, onRadius, onPlace, onActive, onRemove }: Props) {
  const site = sites.find((s) => s.id === active)
  return (
    <>
      <p className="lead">What is listed around a new {focus}?</p>
      <p className="note">Put a site on the map and read what the dataset holds around it. Distances are straight lines, not travel times.</p>
      <div className="line">
        <button className="button" onClick={onPlace} aria-pressed={placing}>{placing ? 'Click the map to place it' : sites.length ? 'Place another site' : 'Place a site'}</button>
        <label>Radius{' '}
          <select name="radius" value={radius} onChange={(e) => onRadius(Number(e.target.value))}>
            {RADII.map((r) => <option key={r} value={r}>{r} km</option>)}
          </select>
        </label>
      </div>

      {placing && <p className="note">Or move to the map with Tab, use the arrow keys, and press Enter to place it in the centre. Escape cancels.</p>}

      {sites.length > 0 && (
        <div className="scroll">
          <table data-testid="sites">
            <thead><tr><th>Site</th><th>Competitors</th><th>Brands</th><th>Nearest {focus}</th><th /></tr></thead>
            <tbody>
              {sites.map((s) => (
                <tr key={s.id} className={s.id === active ? 'active' : ''}>
                  <th><button className="link" aria-pressed={s.id === active} onClick={() => onActive(s.id)}>{s.label}</button></th>
                  <td>{s.report.competitors.length}</td>
                  <td>{s.report.brands.length}</td>
                  <td>{s.report.nearestOwn ? km(s.report.nearestOwn.km) : 'none'}</td>
                  <td><button className="close" aria-label={`Remove ${s.label}`} onClick={() => onRemove(s.id)}>×</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {site && (
        <section>
          <h2>Within {radius} km of {site.label}</h2>
          {site.report.own.length > 0 && <p className="warn">{count(site.report.own.length, `${focus} place`)} already inside this radius. A new one would share the same area.</p>}
          {site.report.brands.length === 0 ? <p className="note">No competitor is listed here. Try a wider radius.</p> : (
            <table>
              <thead><tr><th>Brand</th><th>Places</th><th>Nearest</th></tr></thead>
              <tbody>{site.report.brands.map((b) => <tr key={b.brand}><th>{b.brand}</th><td>{b.count}</td><td>{km(b.nearestKm)}</td></tr>)}</tbody>
            </table>
          )}
          {site.report.approximate > 0 && <p className="note">{count(site.report.approximate, 'more place')} may be nearby. The dataset knows only the city, so they are not counted.</p>}
          {site.report.lookalikes.length > 0 && (
            <p>Most like {site.report.lookalikes.map((l) => `${l.city.label} (${percent(l.likeness)})`).join(', ')}, where {focus} already is. The figure is the share of listed competing brands the two have in common, nothing more.</p>
          )}
        </section>
      )}
    </>
  )
}
