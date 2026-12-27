import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { buildAffinity, closestBrand } from './core/affinity.ts'
import { compareSnapshots } from './core/changes.ts'
import { buildCities, fold, type City } from './core/cities.ts'
import { assignPositions } from './core/dial.ts'
import { bounds, centre, circleRing } from './core/geo.ts'
import { importTable, readTable, tableMapping } from './core/importer.ts'
import { alongside, buildStreets, groupStops, STREET_BRANDS, streetMatches, walk } from './core/streets.ts'
import { reportSite } from './core/scenario.ts'
import type { Dataset, LngLat, Place } from './core/types.ts'
import { findWhitespace, testRanking, type Candidate } from './core/whitespace.ts'
import { AtlasMap, type Camera, type Mark } from './map/AtlasMap.tsx'
import { FlatMap } from './map/FlatMap.tsx'
import type { Basemap } from './map/basemap.ts'
import { densityCells, resolutionForZoom } from './map/density.ts'
import { dialId, pinId } from './map/icons.ts'
import { alignSpelling, type Renames } from './core/brands.ts'
import { DataDialog } from './ui/DataDialog.tsx'
import { Dial } from './ui/Dial.tsx'
import { count } from './ui/format.ts'
import { useNarrow } from './ui/useNarrow.ts'
import { whereabouts, WORDS, type Unit } from './ui/units.ts'
import { PlaceSheet } from './ui/PlaceSheet.tsx'
import { ChangesView } from './views/ChangesView.tsx'
import { OverlapView } from './views/OverlapView.tsx'
import { ExploreView } from './views/ExploreView.tsx'
import { ScenarioView, type Site } from './views/ScenarioView.tsx'
import { StreetStops } from './views/StreetStops.tsx'
import { WhitespaceView } from './views/WhitespaceView.tsx'

const VIEWS = [
  ['explore', 'Explore'], ['gaps', 'White space'], ['overlap', 'Overlap'], ['site', 'New site'], ['changes', 'Changes'],
] as const
type View = (typeof VIEWS)[number][0]
const NONE: never[] = []

async function loadBundled(file: string, name: string, bundled: Dataset['bundled']): Promise<Dataset> {
  const response = await fetch(new URL(`data/${file}`, document.baseURI))
  if (!response.ok) throw new Error(`The data did not load (status ${response.status}).`)
  const table = readTable(file, await response.text())
  return { name, bundled, places: importTable(table, tableMapping(table)).places }
}
/** The invented example has two dates, so it can also show changes. */
const BUNDLED = {
  open: () => Promise.all([loadBundled('watches.geojson', 'Four watch brands', 'open'), null]),
  example: () => Promise.all([loadBundled('demo-2026.geojson', 'Example 2026', 'example'), loadBundled('demo-2025.geojson', 'Example 2025', 'example')]),
}

/** View, focus brand and open street live in the address, so a link opens the same question. Your own data never does. */
const fromAddress = () => new URLSearchParams(location.hash.slice(1))

export function App() {
  const [current, setCurrent] = useState<Dataset | null>(null)
  const [earlier, setEarlier] = useState<Dataset | null>(null)
  // Every load starts a fresh workspace, so no filter or selection outlives its data.
  const [loads, setLoads] = useState(0)
  // Kept so that an earlier snapshot of the same data gets the same brand names.
  const [renames, setRenames] = useState<Renames>({})
  const [failure, setFailure] = useState('')
  const openBundled = (which: keyof typeof BUNDLED) => BUNDLED[which]()
    .then(([now, then]) => { setCurrent(now); setEarlier(then); setFailure(''); setLoads((n) => n + 1) })
    .catch((error: Error) => setFailure(error.message))
  useEffect(() => { void openBundled(fromAddress().get('data') === 'example' ? 'example' : 'open') }, [])
  if (!current) return <main className="blank"><p>{failure ? `${failure} Reload the page to try again.` : 'Loading the atlas'}</p></main>
  return (
    <Workspace key={loads} current={current} earlier={earlier} renames={renames} failure={failure} onRename={setRenames} onBundled={(which) => void openBundled(which)}
      onLoad={(dataset, as) => {
        if (as === 'earlier') setEarlier(dataset)
        // An earlier snapshot of other data would compare two unrelated files.
        else { setCurrent(dataset); setEarlier(null); setLoads((n) => n + 1) }
      }} />
  )
}

interface WorkspaceProps { current: Dataset; earlier: Dataset | null; renames: Renames; failure: string; onRename: (r: Renames) => void; onLoad: (d: Dataset, as: 'current' | 'earlier') => void; onBundled: (which: 'open' | 'example') => void }

function Workspace({ current, earlier, renames, failure, onRename, onLoad, onBundled }: WorkspaceProps) {
  const totals = useMemo(() => {
    const map = new Map<string, number>()
    for (const { brand } of current.places) map.set(brand, (map.get(brand) ?? 0) + 1)
    return map
  }, [current])
  const brands = useMemo(() => [...totals.keys()].sort((a, b) => a.localeCompare(b)), [totals])
  const countries = useMemo(() => [...new Set(current.places.map((p) => p.country).filter(Boolean))].sort((a, b) => a.localeCompare(b)), [current])
  const allCities = useMemo(() => buildCities(current.places), [current])
  const allStreets = useMemo(() => buildStreets(current.places), [current])

  const [view, setView] = useState<View>(() => VIEWS.find(([id]) => id === fromAddress().get('view'))?.[0] ?? 'explore')
  const [focus, setFocus] = useState(() => brands.find((b) => b === fromAddress().get('brand')) ?? brands[0] ?? '')
  const dial = useMemo(() => assignPositions(totals, focus), [totals, focus])
  // Streets are the better lens when brands seek each other's company, as luxury brands do.
  const [unit, setUnit] = useState<Unit>(() => (allStreets.length >= 10 ? 'streets' : 'cities'))
  const linked = useMemo(() => (current.bundled ? allStreets.find((s) => s.key === fromAddress().get('street')) : undefined), [current, allStreets])
  const [openArea, setOpenArea] = useState<string | null>(linked?.key ?? null)
  const [query, setQuery] = useState('')
  const [country, setCountry] = useState<string | null>(null)
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())
  const [density, setDensity] = useState(false)
  const [basemap, setBasemap] = useState<Basemap>('plain')
  const [minBrands, setMinBrands] = useState(() => Math.min(3, Math.max(1, brands.length - 1)))
  const [openGap, setOpenGap] = useState<string | null>(null)
  const [pair, setPair] = useState<[string, string] | null>(null)
  const [sites, setSites] = useState<Site[]>([])
  const [activeSite, setActiveSite] = useState<number | null>(null)
  const [radius, setRadius] = useState(3)
  const [placing, setPlacing] = useState(false)
  const [sheet, setSheet] = useState<Place[]>([])
  const [dataOpen, setDataOpen] = useState(false)
  const [notice, setNotice] = useState('')
  const [simple, setSimple] = useState(false)
  // Other luxury houses that also make watches. Loaded on request, drawn beside the atlas and never counted in it.
  const [houses, setHouses] = useState<Place[]>(NONE)
  const [alsoOn, setAlsoOn] = useState(false)
  // Brands without an open list, as another source reports them. Named beside an open street, never counted.
  const [reported, setReported] = useState<Place[]>(NONE)
  // The bundled atlas has its own earlier date, for the brands whose list goes back that far.
  const [january, setJanuary] = useState<Place[]>(NONE)
  const wantsJanuary = current.bundled === 'open' && !earlier && view === 'changes'
  useEffect(() => {
    if (wantsJanuary && !january.length) loadBundled('earlier.geojson', '', 'open').then((d) => setJanuary(d.places)).catch((error: Error) => setNotice(error.message))
  }, [wantsJanuary, january])
  const [zoom, setZoom] = useState(1.7)
  const [camera, setCamera] = useState<Camera | null>(() => {
    if (linked) return { box: bounds(linked.places.map((p) => p.at))!, maxZoom: 16.5 }
    const box = current.bundled ? null : bounds(current.places.map((p) => p.at))
    return box && { box }
  })

  useEffect(() => {
    history.replaceState(history.state, '', `#${new URLSearchParams({ view, brand: focus, ...(current.bundled === 'example' && { data: 'example' }), ...(current.bundled && unit === 'streets' && openArea && { street: openArea }) })}`)
  }, [view, focus, current, unit, openArea])
  useEffect(() => {
    if (!placing) return
    const stop = (e: KeyboardEvent) => { if (e.key === 'Escape') setPlacing(false) }
    addEventListener('keydown', stop)
    return () => removeEventListener('keydown', stop)
  }, [placing])

  const needle = useDeferredValue(fold(query))
  // A street found by its name brings all its places, so the list, the totals and the map agree.
  const scoped = useMemo(() => {
    const named = new Set(needle ? allStreets.filter((s) => streetMatches(s, needle)).flatMap((s) => s.places.map((p) => p.id)) : [])
    return current.places.filter((p) => (!country || p.country === country)
      && (!needle || named.has(p.id) || fold(`${p.name} ${p.address} ${p.city} ${p.country} ${p.brand}`).includes(needle)))
  }, [current, country, needle, allStreets])
  const shown = useMemo(() => (selected.size ? scoped.filter((p) => selected.has(p.brand)) : scoped), [scoped, selected])
  // A street is defined by everyone on it, so a filter picks among streets and never redraws them.
  const shownAreas = useMemo(() => {
    if (unit === 'cities') return buildCities(shown)
    const ids = new Set(shown.map((p) => p.id))
    return allStreets.filter((s) => s.places.some((p) => ids.has(p.id)))
  }, [unit, shown, allStreets])
  const brandRows = useMemo(() => {
    const found = new Map<string, number>()
    for (const { brand } of scoped) found.set(brand, (found.get(brand) ?? 0) + 1)
    return brands.map((brand) => ({ brand, total: found.get(brand) ?? 0 })).sort((a, b) => b.total - a.total || a.brand.localeCompare(b.brand))
  }, [scoped, brands])

  const inCountry = useMemo(() => {
    const all = unit === 'streets' ? allStreets : allCities
    return country ? all.filter((c) => c.country === country) : all
  }, [unit, allStreets, allCities, country])
  // With a country chosen, the ranking and its test use that country alone: a chain that never
  // left home would otherwise look predictable just because other countries are in the file.
  const candidates = useMemo(() => findWhitespace(inCountry, focus, minBrands, current.places), [inCountry, focus, minBrands, current])
  const tested = useMemo(() => testRanking(inCountry, focus, unit === 'streets' ? STREET_BRANDS : 1), [inCountry, focus, unit])
  const cityless = useMemo(() => current.places.filter((p) => p.brand === focus && !p.city).length, [current, focus])
  const affinity = useMemo(() => buildAffinity(inCountry, brands), [inCountry, brands])
  const reports = useMemo(() => sites.map((s) => ({ ...s, report: reportSite(s.at, radius, focus, current.places, allCities) })), [sites, radius, focus, current, allCities])
  const past = useMemo(() => (earlier ? alignSpelling(earlier.places, current.places) : null), [earlier, current])
  const changes = useMemo(() => {
    const before = past ?? (wantsJanuary && january.length ? january : null)
    if (!before) return null
    // A brand without an earlier list would look as if every shop had just opened.
    const known = past ? null : new Set(before.map((p) => p.brand))
    const only = (places: Place[]) => (country ? places.filter((p) => p.country === country) : places)
    return compareSnapshots(only(before), only(known ? current.places.filter((p) => known.has(p.brand)) : current.places))
  }, [past, january, wantsJanuary, current, country])
  const span = !past && january[0] ? { brands: [...new Set(january.map((p) => p.brand))].sort(), from: january[0].capturedAt, to: current.places[0]?.capturedAt ?? '' } : undefined

  const activePair = useMemo((): [string, string] | null => {
    if (pair && pair[0] !== pair[1]) return pair
    const partner = closestBrand(affinity, focus)
    return partner ? [focus, partner] : null
  }, [pair, focus, affinity])

  const cityDial = (city: City, text: string): string => {
    const present = Array.from({ length: dial.size }, () => 0)
    for (const brand of city.counts.keys()) present[dial.slots.get(brand)!] = 1
    return dialId(present, dial.slots.get(focus) ?? -1, text)
  }

  const marks = useMemo((): Mark[] => {
    if (view === 'gaps') {
      // The cities the brand is in give the ranking its context.
      const own = inCountry.filter((c) => c.counts.has(focus)).map((c) => ({ ref: `city:${c.key}`, at: c.at, icon: 'own', rank: 0, always: true }))
      return own.concat(candidates.slice(0, 120).map((c, i) => ({ ref: `gap:${c.city.key}`, at: c.city.at, icon: cityDial(c.city, String(c.competingBrands)), rank: openGap === c.city.key ? -1 : i, always: false })))
    }
    if (view === 'overlap' && activePair) {
      return inCountry.filter((c) => c.counts.has(activePair[0]) && c.counts.has(activePair[1]))
        .map((c) => ({ ref: `city:${c.key}`, at: c.at, icon: cityDial(c, String(c.places.length)), rank: -c.places.length }))
    }
    if (view === 'site') {
      return sites.map((s, i) => ({ ref: `site:${s.id}`, at: s.at, icon: pinId(String(i + 1), true, false), rank: 0, always: true }))
    }
    if (view === 'changes' && changes) {
      return changes.changes.map(({ kind, place }) => ({ ref: `change:${kind}:${place.id}`, at: place.at, icon: `change|${kind}`, rank: 0, always: true }))
    }
    return NONE
  }, [view, candidates, openGap, activePair, inCountry, sites, changes, focus, dial])

  // One open street, wherever it is shown: as a line, as numbered stops and, on a phone, as a page of its own.
  const street = view === 'explore' && unit === 'streets' ? shownAreas.find((s) => s.key === openArea) : undefined
  // From further away the numbers would pile up, so the street is then a ring like any other.
  const numbered = street !== undefined && !density && zoom >= 13
  const stops = useMemo(() => (street && numbered ? groupStops(walk(street.places).order) : NONE), [street, numbered])
  const narrow = useNarrow()
  const page = narrow ? street : undefined
  const [tall, setTall] = useState(false)
  const last = useRef<string | null>(null)
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => { title.current?.focus({ preventScroll: true }) }, [page?.key])
  useEffect(() => {
    // The phone's own back button closes the street.
    const back = () => { if (!history.state?.street) { setOpenArea(null); setSheet([]) } }
    addEventListener('popstate', back)
    return () => removeEventListener('popstate', back)
  }, [])
  const openStreet = (area: City | null) => {
    if (area && unit === 'streets') {
      last.current = narrow ? area.key : null
      setTall(false)
      if (narrow) history.pushState({ street: true }, '')
    }
    setOpenArea(area?.key ?? null)
    if (area) showCity(area)
  }
  const closeStreet = () => { if (history.state?.street) history.back(); else { setOpenArea(null); setSheet([]) } }
  const grip = useRef(0)

  const resolution = resolutionForZoom(zoom)
  const areas = useMemo(() => {
    if (view === 'explore' && density) return densityCells(shown, resolution)
    if (view === 'explore' && unit === 'streets') {
      return street ? [{
        type: 'Feature' as const, properties: { kind: 'walk' }, geometry: { type: 'LineString' as const, coordinates: walk(street.places).order.map((p) => p.at) },
      }] : NONE
    }
    if (view === 'site') {
      return sites.filter((s) => s.id === activeSite).map((s) => ({
        type: 'Feature' as const, properties: { kind: 'radius' }, geometry: { type: 'Polygon' as const, coordinates: [circleRing(s.at, radius)] },
      }))
    }
    return NONE
  }, [view, density, shown, resolution, sites, activeSite, radius, unit, street])

  const mapPlaces = useMemo(() => {
    if (view === 'explore') return density ? NONE : stops.length ? shown.filter((p) => !street!.places.includes(p)) : shown
    if (view === 'site') return current.places
    return NONE
  }, [view, density, shown, current, stops, street])
  const allMarks = useMemo((): Mark[] => (stops.length ? stops.map(({ label, places }, i) => ({
    ref: `stop:${i}`, at: places[0].at, icon: pinId(label, places.some((p) => p.brand === focus), false), rank: i, always: true,
  })) : marks), [stops, marks, focus])
  const labels = useMemo(() => allCities.map((c) => ({ label: c.label, at: c.at, rank: -c.places.length })), [allCities])

  const showAlso = (on: boolean) => {
    setNotice('')
    setSheet([])
    setAlsoOn(on)
    if (on && !houses.length) loadBundled('houses.geojson', '', 'open').then((d) => setHouses(d.places)).catch((error: Error) => { setAlsoOn(false); setNotice(error.message) })
  }
  const wantsReported = current.bundled === 'open' && street !== undefined
  useEffect(() => {
    // Without this file the street is still complete, so a failure stays silent.
    if (wantsReported && !reported.length) loadBundled('reported.geojson', '', 'open').then((d) => setReported(d.places)).catch(() => {})
  }, [wantsReported, reported])
  const rumoured = useMemo(() => (wantsReported && street ? alongside(street.places, reported) : NONE), [wantsReported, street, reported])
  const alsoHouses = alsoOn && view === 'explore' && !density ? houses : NONE
  const also = useMemo(() => [...alsoHouses, ...rumoured], [alsoHouses, rumoured])
  const besides = useMemo(() => (street && alsoHouses.length ? alongside(street.places, alsoHouses) : NONE), [street, alsoHouses])
  const showBasemap = (next: Basemap) => { setNotice(''); setBasemap(next) }
  const goTo = (places: readonly Place[], maxZoom = 12) => {
    const box = bounds(places.map((p) => p.at))
    if (box) setCamera({ box, maxZoom })
  }
  const showCity = (city: City) => { setSheet([]); goTo(city.places, city.town === undefined ? 12 : 16.5) }
  const showPlace = (place: Place) => { setSheet([place]); setCamera({ at: place.at, zoom: Math.max(zoom, 13), low: page !== undefined }) }
  const showGap = (c: Candidate) => {
    const next = openGap === c.city.key ? null : c.city.key
    setOpenGap(next)
    if (next) setCamera({ at: c.city.at, zoom: Math.max(zoom, c.city.town === undefined ? 5 : 14) })
  }
  const addSite = (at: LngLat, label?: string) => {
    const id = Math.max(0, ...sites.map((s) => s.id)) + 1
    setSites([...sites, { id, at, label: label ?? `Site ${id}` }])
    setActiveSite(id)
    setPlacing(false)
  }
  const trySite = (c: Candidate) => {
    // Start from the middle of the exact points, where the competition actually is.
    const exact = c.city.places.filter((p) => p.precision !== 'city')
    addSite(exact.length ? centre(exact.map((p) => p.at)) : c.city.at, c.city.label)
    setView('site')
    goTo(exact.length ? exact : c.city.places)
  }
  const onMark = (ref: string) => {
    const [kind, ...rest] = ref.split(':')
    const key = rest.join(':')
    if (kind === 'gap') { const c = candidates.find((x) => x.city.key === key); if (c) showGap(c) }
    if (kind === 'city') { const c = inCountry.find((x) => x.key === key); if (c) showCity(c) }
    if (kind === 'site') setActiveSite(Number(key))
    if (kind === 'stop') setSheet(stops[Number(key)].places)
    if (kind === 'change') { const c = changes?.changes.find((x) => `${x.kind}:${x.place.id}` === key); if (c) setSheet([c.place]) }
  }

  const MapView = simple ? FlatMap : AtlasMap
  return (
    <div className={page ? `app street${tall ? ' tall' : ''}` : 'app'}>
      {page ? <div className="back"><button onClick={closeStreet}><span aria-hidden="true">‹</span> All streets</button></div> : <header className="top">
        <h1>Dial <span>Stroll</span></h1>
        <label className="brand">Highlight
          <select name="brand" value={focus} onChange={(e) => { setFocus(e.target.value); setPair(null); setOpenGap(null) }}>
            {brands.map((b) => <option key={b}>{b}</option>)}
          </select>
        </label>
        <button className="data" onClick={() => setDataOpen(true)}>
          <strong>{current.name}</strong><span>{current.bundled === 'example' ? 'fictional, open your own' : current.bundled ? 'open your own data' : `${count(current.places.length, 'place')}, change`}</span>
        </button>
      </header>}

      {!page && <nav aria-label="Views">
        {VIEWS.map(([id, label]) => (
          <button key={id} aria-current={view === id ? 'page' : undefined} onClick={() => { setView(id); setPlacing(false); setSheet([]) }}>{label}</button>
        ))}
      </nav>}

      {page ? <main className="panel" key={page.key} data-testid="street">
        <button className="grip" aria-expanded={tall} aria-label="Show more of the list" onClick={() => setTall(!tall)}
          onPointerDown={(e) => { grip.current = e.clientY }}
          onPointerUp={(e) => { const moved = e.clientY - grip.current; if (Math.abs(moved) > 24 && moved > 0 === tall) setTall(!tall) }} />
        <div className="title">
          <Dial present={new Set(page.counts.keys())} plan={dial} focus={focus}>{String(page.counts.size)}</Dial>
          <span><h1 ref={title} tabIndex={-1}>{page.label}</h1><small>{whereabouts(page)}. {count(page.places.length, 'shop')}, {count(page.counts.size, 'brand')}</small></span>
        </div>
        <StreetStops street={page} plan={dial} focus={focus} openData={current.bundled === 'open'} also={besides} reported={rumoured} onPlace={(p) => { setTall(false); showPlace(p) }} />
      </main> : <main className="panel">
        {failure && <p className="warn" role="alert">{failure} What was open is still here.</p>}
        {view !== 'site' && (
          <div className="filters">
            {view === 'explore' && <input type="search" name="search" placeholder="City, street or shop" aria-label="Search by city, street, brand or name" value={query} onChange={(e) => { setQuery(e.target.value); setSheet([]) }} />}
            {countries.length > 1 && (
              <select name="country" aria-label="Country" value={country ?? ''} onChange={(e) => {
                const next = e.target.value || null
                setCountry(next)
                goTo(next ? current.places.filter((p) => p.country === next) : current.places, 9)
              }}>
                <option value="">All countries</option>
                {countries.map((c) => <option key={c}>{c}</option>)}
              </select>
            )}
          </div>
        )}
        {(view === 'explore' || view === 'gaps' || view === 'overlap') && allStreets.length > 0 && (
          <div className="segmented" role="group" aria-label="Count by">
            {(['streets', 'cities'] as const).map((u) => (
              <button key={u} aria-pressed={unit === u} onClick={() => { setUnit(u); setOpenArea(null); setOpenGap(null); setPair(null) }}>{WORDS[u][1][0].toUpperCase() + WORDS[u][1].slice(1)}</button>
            ))}
          </div>
        )}
        {view === 'explore' && (
          <ExploreView shown={shown} brands={brandRows} plan={dial} selected={selected} focus={focus} unit={unit} areas={shownAreas} open={openArea} last={last.current} openData={current.bundled === 'open'} also={besides} reported={rumoured} onStreetMap={basemap === 'plain' && !simple ? () => showBasemap('streets') : undefined}
            onOpen={openStreet} onPlace={showPlace} onClear={() => setSelected(new Set())}
            onToggle={(brand) => { const next = new Set(selected); if (!next.delete(brand)) next.add(brand); setSelected(next); setSheet([]) }} />
        )}
        {view === 'gaps' && (
          <WhitespaceView focus={focus} unit={unit} brands={brands} plan={dial} candidates={candidates} test={tested} minBrands={minBrands} cityless={cityless} total={totals.get(focus) ?? 0} selected={openGap}
            onMinBrands={setMinBrands} onSelect={showGap} onTry={trySite} />
        )}
        {view === 'overlap' && <OverlapView affinity={affinity} focus={focus} unit={unit} pair={activePair} cities={inCountry} places={current.places} onPair={setPair} onCity={showCity} />}
        {view === 'site' && (
          <ScenarioView focus={focus} sites={reports} active={activeSite} radius={radius} placing={placing} onRadius={setRadius}
            onPlace={() => setPlacing(!placing)}
            onActive={(id) => { setActiveSite(id); const s = sites.find((x) => x.id === id); if (s) setCamera({ at: s.at, zoom: Math.max(zoom, 11) }) }}
            onRemove={(id) => { setSites(sites.filter((s) => s.id !== id)); if (activeSite === id) setActiveSite(null) }} />
        )}
        {view === 'changes' && <ChangesView report={changes} span={span} loading={wantsJanuary && !january.length} focus={focus} onPlace={showPlace} onAdd={() => setDataOpen(true)} onExample={current.bundled ? () => onBundled('example') : undefined} />}
      </main>}

      <section className="stage" aria-label="Map">
        <MapView places={mapPlaces} also={also} slots={dial.slots} dialSize={dial.size} focus={focus} marks={allMarks} areas={areas} labels={labels}
          basemap={basemap} camera={camera} placing={placing} onPlaces={setSheet} onMark={onMark} onGround={(at) => addSite(at)} onZoom={setZoom}
          onBasemapError={(message) => { setBasemap('plain'); setNotice(`${message} The plain map stays on.`) }} onUnsupported={() => setSimple(true)} />
        <div className="legend">
          {page ? null : (view === 'explore' && !density) || view === 'gaps' || view === 'overlap' ? (
            <p><span className="wide">Each brand has its own place on the ring.</span> <span><i className="key here" /> listed</span> <span><i className="key gone" /> not listed</span> <span><i className="key focus" /> {focus}</span>{view === 'gaps' && <> <span><i className="key own" /> {focus} is here</span></>}</p>
          ) : view === 'changes' && changes ? <p><span><i className="symbol opened">+</i> added</span> <span><i className="symbol closed">×</i> removed</span> <span><i className="symbol moved">→</i> moved</span></p> : null}
          {view === 'explore' && !page && <label><input type="checkbox" name="density" checked={density} onChange={(e) => setDensity(e.target.checked)} /> Density <small className="wide">places per area, not people or sales</small></label>}
          {view === 'explore' && current.bundled === 'open' && !density && <label><input type="checkbox" name="also" checked={alsoOn} onChange={(e) => showAlso(e.target.checked)} /> Also make watches <small className="wide">other luxury houses, not counted</small></label>}
          {simple ? <p>Simple map. The full one needs WebGL2, which is not available here.</p> : <label><input type="checkbox" name="streets" checked={basemap === 'streets'} onChange={(e) => showBasemap(e.target.checked ? 'streets' : 'plain')} /> Street map <small><span className="wide">loads from </span>openfreemap.org</small></label>}
          {notice && <p className="warn" role="alert">{notice}</p>}
        </div>
        {sheet.length > 0 && <PlaceSheet places={sheet} focus={focus} uncounted={houses.includes(sheet[0]) ? 'This house also makes watches. It is not counted, and this shop may not sell them.' : reported.includes(sheet[0]) ? 'Reported by Overture Maps. Nobody has checked it, so it is not counted.' : undefined} onClose={() => setSheet([])} onPick={(p) => setSheet([p])} />}
      </section>
      {dataOpen && <DataDialog current={current} earlier={earlier} renames={renames} onRename={onRename} onClose={() => setDataOpen(false)}
        onBundled={(which) => { setDataOpen(false); onBundled(which) }} onLoad={(d, as) => { setDataOpen(false); onLoad(d, as) }} />}
    </div>
  )
}
