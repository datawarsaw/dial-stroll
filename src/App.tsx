import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { buildAffinity } from './core/affinity.ts'
import { compareSnapshots } from './core/changes.ts'
import { buildCities, fold, type City } from './core/cities.ts'
import { assignPositions } from './core/dial.ts'
import { bounds, centre, circleRing } from './core/geo.ts'
import { importTable, readTable, tableMapping } from './core/importer.ts'
import { reportSite } from './core/scenario.ts'
import type { Dataset, LngLat, Place } from './core/types.ts'
import { backtest, findWhitespace, type Candidate } from './core/whitespace.ts'
import { AtlasMap, type Camera, type Mark } from './map/AtlasMap.tsx'
import type { Basemap } from './map/basemap.ts'
import { densityCells, resolutionForZoom } from './map/density.ts'
import { dialId, pinId } from './map/icons.ts'
import type { Renames } from './core/brands.ts'
import { DataDialog } from './ui/DataDialog.tsx'
import { count } from './ui/format.ts'
import { PlaceSheet } from './ui/PlaceSheet.tsx'
import { ChangesView } from './views/ChangesView.tsx'
import { OverlapView } from './views/OverlapView.tsx'
import { ExploreView } from './views/ExploreView.tsx'
import { ScenarioView, type Site } from './views/ScenarioView.tsx'
import { WhitespaceView } from './views/WhitespaceView.tsx'

const VIEWS = [
  ['explore', 'Explore'], ['gaps', 'White space'], ['overlap', 'Overlap'], ['site', 'New site'], ['changes', 'Changes'],
] as const
type View = (typeof VIEWS)[number][0]
const NONE: never[] = []

async function loadDemo(year: 2025 | 2026): Promise<Dataset> {
  const response = await fetch(new URL(`data/demo-${year}.geojson`, document.baseURI))
  if (!response.ok) throw new Error(`The demo data did not load (status ${response.status}).`)
  const table = readTable('demo.geojson', await response.text())
  return { name: `Demo ${year}`, synthetic: true, places: importTable(table, tableMapping(table)).places }
}

/** View and focus brand live in the address, so a link opens the same question. Data never does. */
const fromAddress = new URLSearchParams(location.hash.slice(1))

export function App() {
  const [current, setCurrent] = useState<Dataset | null>(null)
  const [earlier, setEarlier] = useState<Dataset | null>(null)
  // Every load starts a fresh workspace, so no filter or selection outlives its data.
  const [loads, setLoads] = useState(0)
  // Kept so that an earlier snapshot of the same data gets the same brand names.
  const [renames, setRenames] = useState<Renames>({})
  const [failure, setFailure] = useState('')
  const demo = () => Promise.all([loadDemo(2026), loadDemo(2025)])
    .then(([now, then]) => { setCurrent(now); setEarlier(then); setLoads((n) => n + 1) })
    .catch((error: Error) => setFailure(error.message))
  useEffect(() => { void demo() }, [])
  if (failure) return <main className="blank"><p>{failure} Reload the page to try again.</p></main>
  if (!current) return <main className="blank"><p>Loading the atlas</p></main>
  return (
    <Workspace key={loads} current={current} earlier={earlier} renames={renames} onRename={setRenames} onDemo={() => void demo()}
      onLoad={(dataset, as) => {
        if (as === 'earlier') setEarlier(dataset)
        // An earlier snapshot of other data would compare two unrelated files.
        else { setCurrent(dataset); setEarlier(null); setLoads((n) => n + 1) }
      }} />
  )
}

interface WorkspaceProps { current: Dataset; earlier: Dataset | null; renames: Renames; onRename: (r: Renames) => void; onLoad: (d: Dataset, as: 'current' | 'earlier') => void; onDemo: () => void }

function Workspace({ current, earlier, renames, onRename, onLoad, onDemo }: WorkspaceProps) {
  const totals = useMemo(() => {
    const map = new Map<string, number>()
    for (const { brand } of current.places) map.set(brand, (map.get(brand) ?? 0) + 1)
    return map
  }, [current])
  const brands = useMemo(() => [...totals.keys()].sort((a, b) => a.localeCompare(b)), [totals])
  const countries = useMemo(() => [...new Set(current.places.map((p) => p.country).filter(Boolean))].sort((a, b) => a.localeCompare(b)), [current])
  const allCities = useMemo(() => buildCities(current.places), [current])

  const [view, setView] = useState<View>(() => VIEWS.find(([id]) => id === fromAddress.get('view'))?.[0] ?? 'explore')
  const [focus, setFocus] = useState(() => brands.find((b) => b === fromAddress.get('brand')) ?? brands[0] ?? '')
  const dial = useMemo(() => assignPositions(totals, focus), [totals, focus])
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
  const [zoom, setZoom] = useState(1.7)
  const [camera, setCamera] = useState<Camera | null>(() => {
    const box = current.synthetic ? null : bounds(current.places.map((p) => p.at))
    return box && { box }
  })

  useEffect(() => {
    history.replaceState(null, '', `#${new URLSearchParams({ view, brand: focus })}`)
  }, [view, focus])
  useEffect(() => {
    if (!placing) return
    const stop = (e: KeyboardEvent) => { if (e.key === 'Escape') setPlacing(false) }
    addEventListener('keydown', stop)
    return () => removeEventListener('keydown', stop)
  }, [placing])

  const needle = useDeferredValue(fold(query))
  const scoped = useMemo(() => current.places.filter((p) =>
    (!country || p.country === country)
    && (!needle || fold(`${p.name} ${p.city} ${p.country} ${p.brand}`).includes(needle))), [current, country, needle])
  const shown = useMemo(() => (selected.size ? scoped.filter((p) => selected.has(p.brand)) : scoped), [scoped, selected])
  const shownCities = useMemo(() => buildCities(shown), [shown])
  const brandRows = useMemo(() => {
    const found = new Map<string, number>()
    for (const { brand } of scoped) found.set(brand, (found.get(brand) ?? 0) + 1)
    return brands.map((brand) => ({ brand, total: found.get(brand) ?? 0 })).sort((a, b) => b.total - a.total || a.brand.localeCompare(b.brand))
  }, [scoped, brands])

  const inCountry = useMemo(() => (country ? allCities.filter((c) => c.country === country) : allCities), [allCities, country])
  // With a country chosen, the ranking and its test use that country alone: a chain that never
  // left home would otherwise look predictable just because other countries are in the file.
  const candidates = useMemo(() => findWhitespace(inCountry, brands, { focus, minBrands }), [inCountry, brands, focus, minBrands])
  const tested = useMemo(() => backtest(inCountry, brands, focus), [inCountry, brands, focus])
  const cityless = useMemo(() => current.places.filter((p) => p.brand === focus && !p.city).length, [current, focus])
  const affinity = useMemo(() => buildAffinity(inCountry, brands), [inCountry, brands])
  const reports = useMemo(() => sites.map((s) => ({ ...s, report: reportSite(s.at, radius, focus, current.places, allCities) })), [sites, radius, focus, current, allCities])
  const changes = useMemo(() => {
    if (!earlier) return null
    const only = (places: Place[]) => (country ? places.filter((p) => p.country === country) : places)
    return compareSnapshots(only(earlier.places), only(current.places))
  }, [earlier, current, country])

  const activePair = useMemo((): [string, string] | null => {
    if (pair && pair[0] !== pair[1]) return pair
    const f = brands.indexOf(focus)
    let best = -1
    let partner = ''
    brands.forEach((brand, b) => {
      if (b === f) return
      const both = affinity.shared[f]?.[b] ?? 0
      const value = both / Math.max(1, affinity.reach[f] + affinity.reach[b] - both)
      if (value > best) { best = value; partner = brand }
    })
    return partner ? [focus, partner] : null
  }, [pair, brands, focus, affinity])

  const cityDial = (city: City, text: string): string => {
    const present = Array.from({ length: dial.size }, () => 0)
    for (const brand of city.counts.keys()) present[dial.slots.get(brand)!] = 1
    return dialId(present, dial.slots.get(focus) ?? -1, text)
  }

  const marks = useMemo((): Mark[] => {
    if (view === 'gaps') {
      // The cities the brand is in give the ranking its context.
      const own = inCountry.filter((c) => c.counts.has(focus)).map((c) => ({ ref: `city:${c.key}`, at: c.at, icon: 'own', rank: 0, always: true }))
      return own.concat(candidates.slice(0, 120).map((c, i) => ({ ref: `gap:${c.city.key}`, at: c.city.at, icon: cityDial(c.city, `${Math.round(c.fit * 100)}%`), rank: openGap === c.city.key ? -1 : i, always: false })))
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

  const resolution = resolutionForZoom(zoom)
  const areas = useMemo(() => {
    if (view === 'explore' && density) return densityCells(shown, resolution)
    if (view === 'site') {
      return sites.filter((s) => s.id === activeSite).map((s) => ({
        type: 'Feature' as const, properties: { kind: 'radius' }, geometry: { type: 'Polygon' as const, coordinates: [circleRing(s.at, radius)] },
      }))
    }
    return NONE
  }, [view, density, shown, resolution, sites, activeSite, radius])

  const mapPlaces = useMemo(() => {
    if (view === 'explore') return density ? NONE : shown
    if (view === 'site') return current.places
    return NONE
  }, [view, density, shown, current])
  const labels = useMemo(() => allCities.map((c) => ({ label: c.label, at: c.at, rank: -c.places.length })), [allCities])

  const goTo = (places: readonly Place[], maxZoom = 12) => {
    const box = bounds(places.map((p) => p.at))
    if (box) setCamera({ box, maxZoom })
  }
  const showCity = (city: City) => { setSheet([]); goTo(city.places) }
  const showPlace = (place: Place) => { setSheet([place]); setCamera({ at: place.at, zoom: Math.max(zoom, 13) }) }
  const showGap = (c: Candidate) => {
    const next = openGap === c.city.key ? null : c.city.key
    setOpenGap(next)
    if (next) setCamera({ at: c.city.at, zoom: Math.max(zoom, 5) })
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
    if (kind === 'city') { const c = allCities.find((x) => x.key === key); if (c) showCity(c) }
    if (kind === 'site') setActiveSite(Number(key))
    if (kind === 'change') { const c = changes?.changes.find((x) => `${x.kind}:${x.place.id}` === key); if (c) setSheet([c.place]) }
  }

  return (
    <div className="app">
      <header className="top">
        <h1>Watch Atlas <span>Open</span></h1>
        <label className="brand">Your brand
          <select name="brand" value={focus} onChange={(e) => { setFocus(e.target.value); setPair(null); setOpenGap(null) }}>
            {brands.map((b) => <option key={b}>{b}</option>)}
          </select>
        </label>
        <button className="data" onClick={() => setDataOpen(true)}>
          <strong>{current.name}</strong><span>{current.synthetic ? 'fictional, open your own' : `${count(current.places.length, 'place')}, change`}</span>
        </button>
      </header>

      <nav aria-label="Views">
        {VIEWS.map(([id, label]) => (
          <button key={id} aria-current={view === id ? 'page' : undefined} onClick={() => { setView(id); setPlacing(false); setSheet([]) }}>{label}</button>
        ))}
      </nav>

      <main className="panel">
        {view !== 'site' && (
          <div className="filters">
            {view === 'explore' && <input type="search" name="search" placeholder="Search" aria-label="Search by city, brand or name" value={query} onChange={(e) => setQuery(e.target.value)} />}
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
        {view === 'explore' && (
          <ExploreView shown={shown} brands={brandRows} plan={dial} selected={selected} focus={focus} cities={shownCities} density={density}
            onDensity={setDensity} onCity={showCity} onPlace={showPlace} onClear={() => setSelected(new Set())}
            onToggle={(brand) => { const next = new Set(selected); if (!next.delete(brand)) next.add(brand); setSelected(next); setSheet([]) }} />
        )}
        {view === 'gaps' && (
          <WhitespaceView focus={focus} brands={brands} plan={dial} candidates={candidates} backtest={tested} minBrands={minBrands} cityless={cityless} total={totals.get(focus) ?? 0} selected={openGap}
            onMinBrands={setMinBrands} onSelect={showGap} onTry={trySite} />
        )}
        {view === 'overlap' && <OverlapView affinity={affinity} focus={focus} pair={activePair} cities={inCountry} onPair={setPair} onCity={showCity} />}
        {view === 'site' && (
          <ScenarioView focus={focus} sites={reports} active={activeSite} radius={radius} placing={placing} onRadius={setRadius}
            onPlace={() => setPlacing(!placing)}
            onActive={(id) => { setActiveSite(id); const s = sites.find((x) => x.id === id); if (s) setCamera({ at: s.at, zoom: Math.max(zoom, 11) }) }}
            onRemove={(id) => { setSites(sites.filter((s) => s.id !== id)); if (activeSite === id) setActiveSite(null) }} />
        )}
        {view === 'changes' && <ChangesView report={changes} focus={focus} onPlace={showPlace} onAdd={() => setDataOpen(true)} />}
      </main>

      <section className="stage" aria-label="Map">
        <AtlasMap places={mapPlaces} slots={dial.slots} dialSize={dial.size} focus={focus} marks={marks} areas={areas} labels={labels}
          basemap={basemap} camera={camera} placing={placing} onPlaces={setSheet} onMark={onMark} onGround={(at) => addSite(at)} onZoom={setZoom}
          onBasemapError={(message) => { setBasemap('plain'); setNotice(`${message} The plain map stays on.`) }} />
        <div className="legend">
          {(view === 'explore' && !density) || view === 'gaps' || view === 'overlap' ? (
            <p><span className="wide">Each brand has its own place on the ring.</span> <span><i className="key here" /> listed</span> <span><i className="key gone" /> not listed</span> <span><i className="key focus" /> {focus}</span>{view === 'gaps' && <> <span><i className="key own" /> {focus} is here</span></>}</p>
          ) : view === 'changes' && changes ? <p><span><i className="symbol opened">+</i> added</span> <span><i className="symbol closed">×</i> removed</span> <span><i className="symbol moved">→</i> moved</span></p> : null}
          <label><input type="checkbox" name="streets" checked={basemap === 'streets'} onChange={(e) => { setNotice(''); setBasemap(e.target.checked ? 'streets' : 'plain') }} /> Street map <small>loads from openfreemap.org</small></label>
          {notice && <p className="warn" role="alert">{notice}</p>}
        </div>
        {sheet.length > 0 && <PlaceSheet places={sheet} focus={focus} onClose={() => setSheet([])} onPick={(p) => setSheet([p])} />}
      </section>
      {dataOpen && <DataDialog current={current} earlier={earlier} renames={renames} onRename={onRename} onClose={() => setDataOpen(false)}
        onDemo={() => { setDataOpen(false); onDemo() }} onLoad={(d, as) => { setDataOpen(false); onLoad(d, as) }} />}
    </div>
  )
}
