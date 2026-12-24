import { useState } from 'react'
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
}

export function ExploreView({ shown, brands, plan, selected, focus, unit, areas, open, openData, onToggle, onClear, onOpen, onPlace }: Props) {
  const [all, setAll] = useState(false)
  const max = Math.max(1, brands[0]?.total ?? 0)
  const ranked = [...areas].sort((a, b) =>
    (unit === 'streets' ? b.counts.size - a.counts.size : 0) || b.places.length - a.places.length || a.label.localeCompare(b.label))
  const [, many] = WORDS[unit]
  return (
    <>
      <p className="lead" data-testid="shown">{count(shown.length, 'place')}{unit === 'streets' ? ', ' : ' in '}{count(areas.length, ...WORDS[unit])}</p>

      {openData && <p className="note">Only {brands.length} brands have an open list we could use. Many great names are missing, so an empty place on the ring says nothing about them.</p>}

      <section>
        <h2>{unit === 'streets' ? 'Streets with the most brands' : 'Cities with the most places'}</h2>
        {unit === 'streets' && <p className="note">A street is a chain of places no more than {STREET_GAP_KM * 1000} m apart, with at least {STREET_BRANDS} brands. A mall counts as one. Names come from the addresses.</p>}
        {ranked.length === 0 && <p className="note">Nothing matches. Clear the search or show all brands.</p>}
        <ul className="rows">
          {ranked.slice(0, all ? undefined : 10).map((area) => (
            <li key={area.key} className={open === area.key ? 'open' : ''}>
              <button aria-expanded={open === area.key} onClick={() => onOpen(open === area.key ? null : area)}>
                <Dial present={new Set(area.counts.keys())} plan={plan} focus={focus}>{String(unit === 'streets' ? area.counts.size : area.places.length)}</Dial>
                <span><strong>{area.label}</strong><small>{whereabouts(area)}</small></span>
                <small>{unit === 'streets' ? count(area.places.length, 'place') : count(area.counts.size, 'brand')}</small>
              </button>
              {open === area.key && <Inside area={area} unit={unit} plan={plan} focus={focus} onPlace={onPlace} />}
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
    </>
  )
}

function Inside({ area, unit, plan, focus, onPlace }: { area: City; unit: Unit; plan: DialPlan; focus: string; onPlace: (p: Place) => void }) {
  const round = unit === 'streets' ? walk(area.places) : null
  const places = round?.order ?? [...area.places].sort((a, b) => a.brand.localeCompare(b.brand) || a.name.localeCompare(b.name))
  const missing = [...plan.slots.keys()].filter((b) => !area.counts.has(b))
  const List = round ? 'ol' : 'ul'
  return (
    <div className="why">
      {round && (
        <>
          <p>{missing.length === 0 ? 'Every brand is here.' : missing.length <= 12 ? <>Not listed here: {missing.join(', ')}.</> : `${missing.length} brands are not listed here.`}</p>
          <p>A round past all of them is about {km(round.km)}, measured in straight lines.</p>
        </>
      )}
      <List className="places">
        {places.map((p) => (
          <li key={p.id}><button className={p.brand === focus ? 'link focus' : 'link'} onClick={() => onPlace(p)}>{p.address ? `${p.name}, ${p.address}` : p.name}</button></li>
        ))}
      </List>
      {round && <button className="button quiet" onClick={() => download(`${area.label}.gpx`, toGpx(`${area.label}, ${area.town}`, round.order), 'application/gpx+xml')}>Save this walk for a phone (GPX)</button>}
    </div>
  )
}
