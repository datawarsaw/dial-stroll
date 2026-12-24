import { useState } from 'react'
import type { City } from '../core/cities.ts'
import type { DialPlan } from '../core/dial.ts'
import type { Place } from '../core/types.ts'
import { Dial } from '../ui/Dial.tsx'
import { count } from '../ui/format.ts'

interface Props {
  shown: Place[]
  brands: Array<{ brand: string; total: number }>
  plan: DialPlan
  selected: ReadonlySet<string>
  focus: string
  cities: City[]
  density: boolean
  onToggle: (brand: string) => void
  onClear: () => void
  onDensity: (on: boolean) => void
  onCity: (city: City) => void
  onPlace: (place: Place) => void
}

export function ExploreView({ shown, brands, plan, selected, focus, cities, density, onToggle, onClear, onDensity, onCity, onPlace }: Props) {
  const [all, setAll] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const max = Math.max(1, brands[0]?.total ?? 0)
  const ranked = [...cities].sort((a, b) => b.places.length - a.places.length || a.label.localeCompare(b.label))
  return (
    <>
      <p className="lead" data-testid="shown">
        {count(shown.length, 'place')} in {count(cities.length, 'city', 'cities')}
      </p>
      <div className="segmented" role="group" aria-label="Map layer">
        <button aria-pressed={!density} onClick={() => onDensity(false)}>Places</button>
        <button aria-pressed={density} onClick={() => onDensity(true)}>Density</button>
      </div>
      {density && <p className="note">Darker cells hold more of the places shown. Cells get finer as you zoom in. This counts listings, not people or sales.</p>}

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
        <h2>Cities</h2>
        {ranked.length === 0 && <p className="note">Nothing matches. Clear the search or show all brands.</p>}
        <ul className="rows">
          {ranked.slice(0, all ? undefined : 12).map((city) => (
            <li key={city.key} className={open === city.key ? 'open' : ''}>
              <button aria-expanded={open === city.key} onClick={() => { setOpen(open === city.key ? null : city.key); if (open !== city.key) onCity(city) }}>
                <Dial present={new Set(city.counts.keys())} plan={plan} focus={focus}>{String(city.places.length)}</Dial>
                <span><strong>{city.label}</strong><small>{city.country}</small></span>
                <small>{count(city.counts.size, 'brand')}</small>
              </button>
              {open === city.key && (
                <ul className="places">
                  {[...city.places].sort((a, b) => a.brand.localeCompare(b.brand) || a.name.localeCompare(b.name)).map((p) => (
                    <li key={p.id}><button className={p.brand === focus ? 'link focus' : 'link'} onClick={() => onPlace(p)}>{p.address ? `${p.name}, ${p.address}` : p.name}</button></li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
        {ranked.length > 12 && <button className="link" onClick={() => setAll(!all)}>{all ? 'Show fewer cities' : `Show all ${ranked.length} cities`}</button>}
      </section>
    </>
  )
}
