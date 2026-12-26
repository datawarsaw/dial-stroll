import { Fragment } from 'react'
import { distanceKm } from '../core/geo.ts'
import { toGpx, walk } from '../core/streets.ts'
import type { City } from '../core/cities.ts'
import type { DialPlan } from '../core/dial.ts'
import type { Place } from '../core/types.ts'
import { download, km } from '../ui/format.ts'

interface Props { street: City; plan: DialPlan; focus: string; openData: boolean; also: Place[]; reported: Place[]; onPlace: (p: Place) => void; onStreetMap?: () => void }

/** What is on a street, as numbered stops. The numbers are the ones on the map. */
export function StreetStops({ street, plan, focus, openData, also, reported, onPlace, onStreetMap }: Props) {
  const round = walk(street.places)
  const missing = [...plan.slots.keys()].filter((b) => !street.counts.has(b))
  return (
    <>
      <p>{missing.length === 0 ? `All ${plan.slots.size} brands in this data are here.` : missing.length <= 12 ? <>Not listed here: {missing.join(', ')}.</> : `${missing.length} brands are not listed here.`}</p>
      <Beside label="Reported here, not checked" places={reported} onPlace={onPlace} />
      <Beside label="Also here, not counted" places={also} onPlace={onPlace} />
      <p>Suggested order, {km(round.km)} in straight lines. These are stops, not walking directions.</p>
      <button className="button quiet" onClick={() => download(`${street.label}.gpx`, toGpx(`${street.label}, ${street.town}`, round.order), 'application/gpx+xml')}>Save the stops for a phone (GPX)</button>
      {onStreetMap && <button className="link" onClick={onStreetMap}>Draw the streets (from openfreemap.org)</button>}
      <ol className="places stops">
        {round.order.map((p, i) => {
          const leg = i ? distanceKm(round.order[i - 1].at, p.at) : 0
          return (
            <li key={p.id} className={p.brand === focus ? 'focus' : ''}>
              {i > 0 && <small className="leg">{leg < 0.01 ? 'a few steps' : km(leg)}</small>}
              <button onClick={() => onPlace(p)}><span><strong>{p.name}</strong>{p.address && <small>{p.address}</small>}</span></button>
            </li>
          )
        })}
      </ol>
      {openData && street.places[0].capturedAt && <p className="note">As listed on {street.places[0].capturedAt}. Check address and hours with the brand before you go.</p>}
    </>
  )
}

function Beside({ label, places, onPlace }: { label: string; places: Place[]; onPlace: (p: Place) => void }) {
  if (!places.length) return null
  return <p className="besides">{label}: {places.map((p, i) => <Fragment key={p.id}>{i > 0 && ', '}<button className="link" onClick={() => onPlace(p)}>{p.brand}</button></Fragment>)}.</p>
}
