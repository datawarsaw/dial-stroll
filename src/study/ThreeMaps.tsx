import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { neighbours } from '../core/colocation.ts'
import { buildCities } from '../core/cities.ts'
import { assignPositions } from '../core/dial.ts'
import { buildStreets, walk } from '../core/streets.ts'
import type { LngLat, Place } from '../core/types.ts'
import { AtlasMap, type Camera } from '../map/AtlasMap.tsx'
import { densityCells, resolutionForZoom } from '../map/density.ts'
import { FlatMap } from '../map/FlatMap.tsx'
import { mapLabels } from '../map/labels.ts'
import { DialKey } from '../ui/DialKey.tsx'
import { Unrolled } from '../views/Unrolled.tsx'
import { StudyHeader } from './Chapters.tsx'
import { usePlaces } from './usePlaces.ts'

type Way = 'dots' | 'rings' | 'relief' | 'unrolled'
interface Step { id: string; way: Way; close: boolean; title: string; body: ReactNode; hides?: ReactNode }

const NONE: never[] = []
const nothing = () => {}

/** Which step the reader is at: the last one whose top has passed the reading line. */
function useStep(count: number, line: () => number): [number, (i: number) => (el: HTMLElement | null) => void] {
  const [step, setStep] = useState(0)
  const steps = useRef<Array<HTMLElement | null>>([])
  useEffect(() => {
    let frame = 0
    const read = () => {
      frame = 0
      const at = line()
      let now = 0
      steps.current.slice(0, count).forEach((el, i) => { if (el && el.getBoundingClientRect().top <= at) now = i })
      setStep(now)
    }
    const ask = () => { frame ||= requestAnimationFrame(read) }
    read()
    addEventListener('scroll', ask, { passive: true })
    addEventListener('resize', ask)
    return () => { cancelAnimationFrame(frame); removeEventListener('scroll', ask); removeEventListener('resize', ask) }
  }, [count, line])
  return [step, (i) => (el) => { steps.current[i] = el }]
}
/** Two thirds down the part of the window that the text has to itself. */
const readingLine = () => (innerWidth <= 820 ? innerHeight * 0.8 : innerHeight * 0.62)

function Stage({ places, way, close }: { places: Place[]; way: Way; close: boolean }) {
  const [simple, setSimple] = useState(false)
  const [zoom, setZoom] = useState(2)
  const cities = useMemo(() => buildCities(places), [places])
  const streets = useMemo(() => buildStreets(places), [places])
  const { dial, focus } = useMemo(() => {
    const brands = [...new Set(places.map((p) => p.brand))].sort()
    const totals = new Map(brands.map((b) => [b, places.filter((p) => p.brand === b).length]))
    return { dial: assignPositions(totals, brands[0]), focus: brands[0] }
  }, [places])
  const longest = useMemo(() => streets.toSorted((a, b) => walk(b.places).km - walk(a.places).km), [streets])
  const labels = useMemo(() => mapLabels(cities, streets), [cities, streets])
  const relief = way === 'relief'
  const resolution = resolutionForZoom(zoom)
  const areas = useMemo(() => (relief ? densityCells(places, resolution) : NONE), [relief, places, resolution])
  const target = longest[0]?.at
  const camera = useMemo((): Camera | null => {
    if (!target) return null
    const narrow = innerWidth <= 820
    // Rings go close enough for shops to stand alone. Columns need more ground around them, and room above.
    if (close) return { at: target, zoom: relief ? (narrow ? 14 : 14.8) : narrow ? 15.2 : 16 }
    return { at: [12, 30] as LngLat, zoom: narrow ? (relief ? 0.9 : 1.1) : 2 }
  }, [target, close, relief])
  const MapView = simple ? FlatMap : AtlasMap
  return (
    <div className="stage" data-way={way}>
      {/* The page has to scroll under a finger, so the pictures here do not answer to it. The atlas does. */}
      <div className="still" inert={simple} hidden={way === 'unrolled'}>
        <MapView still places={way === 'rings' ? places : NONE} also={way === 'dots' ? places : NONE} slots={dial.slots} dialSize={dial.size} focus={focus} marks={NONE} areas={areas}
          labels={way === 'dots' ? NONE : labels} relief={relief} camera={camera} placing={false} onPlaces={nothing} onMark={nothing} onGround={nothing} onZoom={setZoom} onUnsupported={() => setSimple(true)} />
      </div>
      {simple && relief && <p className="legend">This browser cannot draw columns, so a darker cell stands for a taller one.</p>}
      {way === 'rings' && <div className="legend"><DialKey plan={dial} focus={focus} /></div>}
      {way === 'unrolled' && <Unrolled streets={longest.slice(0, innerWidth <= 820 ? 6 : 12)} total={streets.length} focus={focus} />}
    </div>
  )
}

export function ThreeMaps() {
  const { places, failure } = usePlaces()
  const facts = useMemo(() => {
    if (!places) return null
    const streets = buildStreets(places)
    const longest = streets.toSorted((a, b) => walk(b.places).km - walk(a.places).km)[0]
    const compact = streets.filter((s) => walk(s.places).km < 0.05).length
    const cells = densityCells(places, resolutionForZoom(2)).map((c) => Number(c.properties?.count)).sort((a, b) => b - a)
    return { total: places.length, covered: neighbours(places, 100).filter((n) => n.length).length, streets: streets.length, name: longest.label, town: longest.town, shops: longest.places.length, metres: Math.round(walk(longest.places).km * 1000), compact, fullest: cells[0], cells: cells.length }
  }, [places])
  const n = (value: number) => value.toLocaleString('en')
  const steps: Step[] = facts ? [
    { id: 'dots', way: 'dots', close: false, title: 'Start with the plain thing', body: <p>One dot for each of the {n(facts.total)} shops. It looks complete, and most of it is hidden: {n(facts.covered)} shops have another one within 100 km, which is about the width of a dot here. London and a single shop in the desert look the same.</p> },
    { id: 'rings', way: 'rings', close: false, title: 'Rings: who is where', body: <p>Shops that would cover each other become one ring. The number says how many. Each brand owns one quarter, like an hour on a dial, and its arc grows with its share. A thin line means the brand is missing.</p>, hides: 'The exact place. A ring sits in the middle of its group, and the groups come from the screen, not from countries.' },
    { id: 'rings-close', way: 'rings', close: true, title: 'Closer in, detail arrives', body: <p>Zoom in and the rings part, until single shops appear under their own two letters. Water and main roads come first, then side streets, then buildings and names. Each appears only when it can be read. This is {facts.name} in {facts.town}.</p> },
    { id: 'relief', way: 'relief', close: false, title: 'Relief: how many', body: <p>Now the ground is cut into hexagons of similar size and the shops in each are counted. A cell stays where it is however you turn the globe, so places can be compared. The fullest of the {facts.cells} cells holds {facts.fullest} shops.</p>, hides: 'The brands, and whatever stands behind a tall column. Heights follow the square root of the count, or small places would vanish, so twice as tall means four times as many.' },
    { id: 'relief-close', way: 'relief', close: true, title: 'The same street, counted', body: <p>{facts.name} again. The hexagons shrink as you come closer, so one column splits into several. The height starts afresh at each size: compare columns within one picture, never between two.</p> },
    { id: 'unrolled', way: 'unrolled', close: true, title: 'Unrolled: how close', body: <p>The last one lets go of the map. Each of the {facts.streets} streets is pulled straight along its walk and laid on one ruler. {facts.name} takes {facts.metres} m to pass {facts.shops} shops. {facts.compact} whole streets fit within 50&nbsp;m.</p>, hides: 'Everything about where. The distances are straight lines between doors, not the way you would walk.' },
  ] : []
  const line = useCallback(readingLine, [])
  const [step, mark] = useStep(steps.length, line)
  const now = steps[step]
  return (
    <>
      <StudyHeader here="Three maps" />
      <main>
        <div className="column">
          <h1>One dataset, three maps</h1>
          <p className="intro">A map is an answer, so it helps to know the question. Here are the same luxury watch shops drawn for three of them, with what each drawing shows and what it hides.</p>
          {failure && <p className="warn">{failure} Reload the page to try again.</p>}
        </div>
        {places && now && <section className="walkthrough" aria-label="The three maps">
          <Stage places={places} way={now.way} close={now.close} />
          <ol>
            {steps.map((s, i) => (
              <li key={s.id} ref={mark(i)} aria-current={i === step ? 'step' : undefined} data-step={s.id}>
                <div>
                  <h2>{s.title}</h2>
                  {s.body}
                  {s.hides && <p className="hides"><strong>What it hides.</strong> {s.hides}</p>}
                  {s.way !== 'dots' && !(s.close && s.way !== 'unrolled') && <a href={`./#view=explore${s.way === 'rings' ? '' : `&map=${s.way}`}`}>Open this view in the atlas</a>}
                </div>
              </li>
            ))}
          </ol>
        </section>}
        <div className="column">
          <h2>Which one to use</h2>
          <div className="scroll"><table className="choose">
            <thead><tr><th scope="col">You ask</th><th scope="col">Use</th><th scope="col">Not for</th></tr></thead>
            <tbody>
              <tr><td>Who is here, and who is missing?</td><th scope="row">Rings</th><td>Comparing the size of two regions</td></tr>
              <tr><td>Where are the most shops?</td><th scope="row">Relief</th><td>Telling brands apart</td></tr>
              <tr><td>How tightly do they stand?</td><th scope="row">Unrolled</th><td>Finding your way</td></tr>
            </tbody>
          </table></div>
          <h2>Choices that hold it together</h2>
          <ul className="limits">
            <li><strong>One colour for data, one for the question.</strong> Blue is every shop. Red is the one brand you ask about. More brands would not need more colours, because a brand is known by its place on the ring.</li>
            <li><strong>Nothing by colour alone.</strong> Every ring carries a number, every disc two letters.</li>
            <li><strong>The world first, the streets on demand.</strong> The globe is drawn from small files. Street tiles are loaded only when you come close, and the map still works if they do not arrive.</li>
            <li><strong>The limits are written next to the picture.</strong> Four brands are not the whole market, so an empty quarter says that a brand is not in this data, and no more than that.</li>
          </ul>
          <h2>A picture suggests. Then test it.</h2>
          <p>On all three maps the same brands seem to stand side by side. That can be a pattern, or just what crowded streets do. The next chapter shuffles the names on the doors to find out.</p>
          <p><a className="button" href="./next-door.html">Next door by choice, or by chance?</a></p>
          <p>The code, the data and the method are open: <a href="https://github.com/datawarsaw/dial-stroll" target="_blank" rel="noreferrer noopener">see the project on GitHub</a>.</p>
        </div>
      </main>
    </>
  )
}
