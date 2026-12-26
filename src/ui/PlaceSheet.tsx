import type { Place } from '../core/types.ts'
import { count, webAddress } from './format.ts'

const PRECISION = { address: 'Address level', street: 'Street', venue: 'Building or mall', city: 'City only, the point is approximate' }

interface Props { places: Place[]; focus: string; /** From the list that is shown but never counted. */ uncounted: boolean; onClose: () => void; onPick: (place: Place) => void }

export function PlaceSheet({ places, focus, uncounted, onClose, onPick }: Props) {
  const place = places.length === 1 ? places[0] : null
  const link = place && webAddress(place.source)
  return (
    <aside className="sheet" data-testid="sheet" aria-label="Selected place">
      <header>
        <h2>{place ? place.name : `${count(places.length, 'place')} at one address`}</h2>
        <button className="close" aria-label="Close" onClick={onClose}>×</button>
      </header>
      {uncounted && <p className="note">This house also makes watches. It is not counted, and this shop may not sell them.</p>}
      {place ? (
        <dl className="facts">
          <dt>Brand</dt><dd className={place.brand === focus ? 'focus' : ''}>{place.brand}</dd>
          <dt>City</dt><dd>{[place.city, place.country].filter(Boolean).join(', ') || 'Not given'}</dd>
          {place.address && <><dt>Address</dt><dd>{place.address}</dd></>}
          <dt>Position</dt><dd>{PRECISION[place.precision]}</dd>
          <dt>Captured</dt><dd>{place.capturedAt || 'Not given'}</dd>
          <dt>Source</dt><dd>{link ? <a href={link} target="_blank" rel="noreferrer noopener">{new URL(link).hostname}</a> : place.source || 'Not given'}</dd>
          <dt>ID</dt><dd>{place.id}</dd>
        </dl>
      ) : (
        <ul className="rows compact">
          {places.map((p) => <li key={p.id}><button onClick={() => onPick(p)}><span><strong>{p.name}</strong><small>{p.brand}</small></span></button></li>)}
        </ul>
      )}
    </aside>
  )
}
