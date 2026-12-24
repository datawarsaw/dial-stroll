import { useEffect, useRef, useState } from 'react'
import type { City } from '../core/cities.ts'
import type { DialPlan } from '../core/dial.ts'
import { STREET_BRANDS, STREET_GAP_KM, toGpx, walk } from '../core/streets.ts'
import type { Place } from '../core/types.ts'
import { Dial } from '../ui/Dial.tsx'
import { count, download, km } from '../ui/format.ts'
import { whereabouts, WORDS, type Unit } from '../ui/units.ts'

interface Props {
  shown: Place[]
  brands: Array<{ brand: string; total: number }>
  plan: DialPlan
  selected: ReadonlySet<string>
  focus: string
  unit: Unit
  areas: City[]
  open: string | null
  /** The bundled list covers only brands with open data, and readers should know. */
  openData: boolean
  onToggle: (brand: string) => void
  onClear: () => void
  onOpen: (area: City | null) => void
  onPlace: (place: Place) => void
  /** Missing when the street map is on. */
  onStreetMap?: () => void
}

export function ExploreView({ shown, brands, plan, selected, focus, unit, areas, open, openData, onToggle, onClear, onOpen, onPlace, onStreetMap }: Props) {
  const [all, setAll] = useState(false)
  const max = Math.max(1, brands[0]?.total ?? 0)
  const ranked = [...areas].sort((a, b) =>
    (unit === 'streets' ? b.counts.size - a.counts.size : 0) || b.places.length - a.places.length || a.label.localeCompare(b.label))
  // A linked street can rank far down, and it still has to be on the page.
  const listed = ranked.filter((area, i) => all || i < 10 || area.key === open)
  const rows = useRef<HTMLUListElement>(null)
  useEffect(() => { rows.current?.querySelector('.open')?.scrollIntoView({ block: 'nearest' }) }, [])
  const [, many] = WORDS[unit]
  return (
    <>
      <p className="lead" data-testid="shown">{count(shown.length, 'place')}{unit === 'streets' ? ', ' : ' in '}{count(areas.length, ...WORDS[unit])}</p>

      {openData && <p className="note">{brands.length} brands so far. Others may be on these streets too.</p>}

      <section>
        <h2>{unit === 'streets' ? 'Streets with the most brands' : 'Cities with the most places'}</h2>
        {ranked.length === 0 && <p className="note">Nothing matches. Clear the search or show all brands.</p>}
        <ul className="rows" ref={rows}>
          {listed.map((area) => (
            <li key={area.key} className={open === area.key ? 'open' : ''}>
              <button aria-expanded={open === area.key} onClick={() => onOpen(open === area.key ? null : area)}>
                <Dial present={new Set(area.counts.keys())} plan={plan} focus={focus}>{String(unit === 'streets' ? area.counts.size : area.places.length)}</Dial>
                <span><strong>{area.label}</strong><small>{whereabouts(area)}</small></span>
                <small className="sums">{count(area.counts.size, 'brand')}<br />{count(area.places.length, 'place')}</small>
              </button>
              {open === area.key && <Inside area={area} unit={unit} plan={plan} focus={focus} openData={openData} onPlace={onPlace} onStreetMap={onStreetMap} />}
            </li>
          ))}
        </ul>
        {ranked.length > 10 && <button className="link" onClick={() => setAll(!all)}>{all ? `Show fewer ${many}` : `Show all ${ranked.length} ${many}`}</button>}
      </section>

      <section>
        <header><h2>Brands</h2>{selected.size > 0 && <button className="link" onClick={onClear}>Show all brands</button>}</header>
        <ul className="bars">
          {brands.map(({ brand, total }) => (
            <li key={brand}>
              <button aria-pressed={selected.has(brand)} className={brand === focus ? 'focus' : ''} onClick={() => onToggle(brand)}>
                <span>{brand}</span>
                <i hidden={total === 0} style={{ inlineSize: `${(total / max) * 100}%` }} />
                <b>{total}</b>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section>
        {unit === 'streets' && <p className="note">A street is a chain of places no more than {STREET_GAP_KM * 1000} m apart, with at least {STREET_BRANDS} brands. A mall counts as one. Names come from the addresses.</p>}
        {openData && <p className="note">Independent, not affiliated with the brands listed. Some shops are run by partners.</p>}
      </section>
    </>
  )
}

function Inside({ area, unit, plan, focus, openData, onPlace, onStreetMap }: { area: City; unit: Unit; plan: DialPlan; focus: string; openData: boolean; onPlace: (p: Place) => void; onStreetMap?: () => void }) {
  const round = unit === 'streets' ? walk(area.places) : null
  const places = round?.order ?? [...area.places].sort((a, b) => a.brand.localeCompare(b.brand) || a.name.localeCompare(b.name))
  const missing = [...plan.slots.keys()].filter((b) => !area.counts.has(b))
  const List = round ? 'ol' : 'ul'
  return (
    <div className="why">
      {round && (
        <>
          <p>{missing.length === 0 ? `All ${plan.slots.size} brands in this data are here.` : missing.length <= 12 ? <>Not listed here: {missing.join(', ')}.</> : `${missing.length} brands are not listed here.`}</p>
          <p>Suggested order, {km(round.km)} in straight lines. These are stops, not walking directions.</p>
          <button className="button quiet" onClick={() => download(`${area.label}.gpx`, toGpx(`${area.label}, ${area.town}`, round.order), 'application/gpx+xml')}>Save the stops for a phone (GPX)</button>
          {onStreetMap && <button className="link" onClick={onStreetMap}>Draw the streets (from openfreemap.org)</button>}
        </>
      )}
      <List className="places">
        {places.map((p) => (
          <li key={p.id}><button className={p.brand === focus ? 'link focus' : 'link'} onClick={() => onPlace(p)}>{p.address ? `${p.name}, ${p.address}` : p.name}</button></li>
        ))}
      </List>
      {openData && places[0].capturedAt && <p className="note">As listed on {places[0].capturedAt}. Check address and hours with the brand before you go.</p>}
    </div>
  )
}
