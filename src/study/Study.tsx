import { useEffect, useState } from 'react'
import type { Chance } from '../core/colocation.ts'
import { importTable, readTable, tableMapping } from '../core/importer.ts'
import { isApproximate } from '../core/geo.ts'
import type { Place } from '../core/types.ts'
import { DEALS, useColocation } from '../ui/useColocation.ts'
import { DealChart, PairChart } from './PairChart.tsx'
import { list, pairName, summary, verdicts } from './words.ts'

const RADII = [50, 150, 300, 500]
const RULES: Array<[Chance, string, string]> = [
  ['free', 'Any shop in the country', 'Names are dealt out freely within each country.'],
  ['apart', 'And brands keep apart from themselves', 'The same, but no more shops may stand beside their own brand than in reality.'],
  ['city', 'And every city keeps its brands', 'As before, but names only move between shops of one city.'],
]

function Test({ places, chance, radius, chosen, onChoose }: { places: Place[]; chance: Chance; radius: number; chosen: number; onChoose: (i: number) => void }) {
  const { result, failed } = useColocation(places, radius / 1000, chance)
  if (failed) return <p className="warn">The test did not run. Reload the page to try again.</p>
  return (
    <div className="test" aria-busy={!result} data-testid={`test-${chance}`}>
      {result ? <>
        <p className="outcome" role="status">{summary(result)}</p>
        <PairChart result={result} max={Math.max(...result.pairs.flatMap((p) => [p.high, p.observed])) * 1.04} chosen={chosen} onChoose={onChoose} />
        <p className="note keys"><i className="key-band" /> middle 95% of the deals <i className="key-dot" /> the real streets <i className="key-dot found" /> clearly different</p>
        <DealChart result={result} index={chosen} />
      </> : <p className="note" role="status">Dealing the names out {DEALS.toLocaleString('en')} times in your browser</p>}
    </div>
  )
}

export function Study() {
  const [places, setPlaces] = useState<Place[] | null>(null)
  const [failure, setFailure] = useState('')
  const [chance, setChance] = useState<Chance>('free')
  const [radius, setRadius] = useState(150)
  const [chosen, setChosen] = useState(0)
  useEffect(() => {
    fetch(new URL('data/watches.geojson', document.baseURI))
      .then((r) => { if (!r.ok) throw new Error(`The data did not load (status ${r.status}).`); return r.text() })
      .then((text) => { const table = readTable('watches.geojson', text); setPlaces(importTable(table, tableMapping(table)).places) })
      .catch((e: Error) => setFailure(e.message))
  }, [])
  // The story below quotes the three tests at the main distance, whatever the reader has set above.
  const free = useColocation(places, 0.15, 'free').result
  const apart = useColocation(places, 0.15, 'apart').result
  const city = useColocation(places, 0.15, 'city').result
  const ready = free && apart && city
  const found = (r: NonNullable<typeof free>) => verdicts(r).filter((v) => v !== 'unclear').length
  const strongest = ready ? apart.pairs.map((_, i) => i).sort((a, b) => apart.pairs[a].p - apart.pairs[b].p || apart.pairs[b].observed / apart.pairs[b].expected - apart.pairs[a].observed / apart.pairs[a].expected)[0] : 0
  const more = (r: NonNullable<typeof free>, i: number) => Math.round((r.pairs[i].observed / r.pairs[i].expected - 1) * 100)
  const change = (n: number) => (n >= 0 ? `${n}% more` : `${-n}% fewer`)
  const findings = apart ? verdicts(apart).flatMap((v, i) => (v === 'unclear' ? [] : [i])) : []
  const exact = places?.filter((p) => !isApproximate(p)) ?? []
  const brands = [...new Set(exact.map((p) => p.brand))].sort()
  return (
    <>
      <header className="top"><a className="home" href="./"><span className="logo">Dial <span>Stroll</span></span></a><a href="./">Open the atlas</a></header>
      <main>
        <h1>Next door by choice, or by chance?</h1>
        <p className="intro">Luxury watch shops crowd onto the same few streets. Some brands seem to turn up side by side again and again. This page tests whether they really do, and shows how easily the test can fool you.</p>
        {failure && <p className="warn">{failure} Reload the page to try again.</p>}

        <h2>The question</h2>
        <p>Two shops count as neighbours when they are at most 150 metres apart. For each pair of brands the page counts the shops that have the other brand as a neighbour. {free && <>Of {free.shops.toLocaleString('en')} shops, {free.besideAny} have another shop within that distance.</>}</p>
        <p>A count means little by itself. If a country has forty watch shops on one street, any two brands will meet there. So the count needs something to be compared with.</p>

        <h2>The test</h2>
        <p>Leave every shop where it is. Take all the brand names off the doors, shuffle them, and deal them out again. Count the neighbours. Do that {DEALS.toLocaleString('en')} times and you know what chance gives on these very streets.</p>
        <p>The hard part is the rule for dealing. Try the three below, from the simplest to the strictest.</p>

        <section className="bench" aria-label="Run the test">
          <fieldset><legend>Who may swap names?</legend>
            {RULES.map(([id, label, help]) => (
              <label key={id}><input type="radio" name="rule" checked={chance === id} onChange={() => setChance(id)} /><span><strong>{label}</strong><small>{help}</small></span></label>
            ))}
          </fieldset>
          <fieldset className="radii"><legend>How near is next door?</legend>
            {RADII.map((r) => <label key={r}><input type="radio" name="radius" checked={radius === r} onChange={() => setRadius(r)} /><span>{r} m</span></label>)}
          </fieldset>
          {places && <Test places={places} chance={chance} radius={radius} chosen={chosen} onChoose={setChosen} />}
        </section>

        <h2>How the simple test misleads</h2>
        {ready ? <>
          <p>Dealt out freely, {found(free) === free.pairs.length ? `all ${free.pairs.length}` : `${found(free)} of ${free.pairs.length}`} pairs look like a pattern. That should make anyone suspicious. When almost everything is a finding, the comparison is usually wrong.</p>
          <p>It is. A brand hardly ever opens two shops of its own side by side: only {free.besideOwn} of {free.shops.toLocaleString('en')} shops have that. A free shuffle ignores this and puts the same name on neighbouring doors all the time. Wherever that happens, two different brands cannot meet. So the shuffle sets chance too low, and every real pair looks remarkable.</p>
          <p>The second rule repairs it, and {found(apart) === 0 ? 'no pair is' : found(apart) === 1 ? 'one pair is' : `${found(apart)} pairs are`} left. {apart.pairs[strongest].pair[0]} and {apart.pairs[strongest].pair[1]} go from {change(more(free, strongest))} than chance to {change(more(apart, strongest))}.</p>

          <h2>What is left</h2>
          <p className="outcome">{summary(apart)}</p>
          <p>The third rule asks where that comes from. It keeps every city’s own mix of brands and only shuffles inside it. {found(city) === 0 ? 'After the correction for trying every pair, no pair passes this strictest test.' : `${found(city)} of ${city.pairs.length} pairs pass this strictest test.`}</p>
          {findings.length > 0 && <ul className="limits">
            {findings.map((i) => {
              const [before, after] = [more(apart, i), more(city, i)]
              return <li key={i}><strong>{pairName(apart.pairs[i])}</strong> go from {change(before)} to {change(after)}. {Math.abs(after) * 2 <= Math.abs(before)
                ? 'So most of it is the choice of city, and not of the door inside it.'
                : `So the choice of city explains little of it.${verdicts(city)[i] === 'unclear' ? ' But with fewer shops to shuffle, the evidence is too thin to call it a pattern inside cities.' : ''}`}</li>
            })}
          </ul>}
          <h2>What this does not show</h2>
          <ul className="limits">
            <li>Not why. A landlord’s plan, a shared owner or a dealer who sells both brands would all look the same here.</li>
            <li>Only {brands.length} brands: {list(brands)}. The missing ones may be the reason two others meet.</li>
            <li>One moment in time, and addresses the brands publish themselves. Dealers and own boutiques are counted alike.</li>
            <li>With {free.pairs.length} pairs, one can stand out by luck. A pair is called a finding only if it still passes at 5% after Holm’s correction for all {free.pairs.length}.</li>
            <li>The distance is a choice. A finding that fades at 50 or 300 metres is a weak one, so try them above.</li>
          </ul>
        </> : !failure && <p className="note">The first results are on their way.</p>}

        <h2>Check it yourself</h2>
        <p>Nothing here is a stored picture. Your browser has just loaded <a href="./data/watches.geojson">the shops</a> and run the tests, with a fixed random seed so that everyone gets the same figures. The locations come from All the Places, under CC0. To run it on your own shops, open the atlas, load a file with up to 10 brands and look under Overlap.</p>
        <p><a className="button" href="./#view=overlap">See the pairs on the map</a></p>
      </main>
    </>
  )
}
