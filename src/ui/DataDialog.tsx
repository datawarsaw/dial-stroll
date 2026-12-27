import { useEffect, useMemo, useRef, useState } from 'react'
import { formatsOfOneChain, renameBrands, type Renames } from '../core/brands.ts'
import { FIELDS, importTable, joinTables, readTable, summarise, tableMapping, toCsv, toGeoJson, type Field, type ImportResult, type Mapping, type Table } from '../core/importer.ts'
import type { Dataset } from '../core/types.ts'
import { count, download } from './format.ts'

const LABELS: Record<Field, string> = {
  id: 'ID', brand: 'Brand', name: 'Name', country: 'Country', city: 'City', address: 'Address', streetName: 'Street name', precision: 'Precision',
  source: 'Source', capturedAt: 'Captured on', lng: 'Longitude', lat: 'Latitude',
}
const REQUIRED: Field[] = ['brand', 'lng', 'lat']
const TEMPLATE = `id,brand,name,country,city,precision,source,capturedAt,longitude,latitude
north-001,Northwind,Northwind Centrum,Poland,Warsaw,address,https://example.com/stores/1,2026-12-01,21.0122,52.2297
south-001,Southpaw,Southpaw Centrum,Poland,Warsaw,address,https://example.com/stores/2,2026-12-01,21.0122,52.2297
`
const LISTED = 200
const MAX_BYTES = 60 * 1024 * 1024

interface Props {
  current: Dataset
  earlier: Dataset | null
  renames: Renames
  onRename: (renames: Renames) => void
  onLoad: (dataset: Dataset, as: 'current' | 'earlier') => void
  onBundled: (which: 'open' | 'example') => void
  onClose: () => void
}

export function DataDialog({ current, earlier, renames, onRename, onLoad, onBundled, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [file, setFile] = useState<{ name: string; table: Table } | null>(null)
  const [mapping, setMapping] = useState<Mapping>({})
  const [error, setError] = useState('')
  const [over, setOver] = useState(false)
  useEffect(() => { dialog.current?.showModal() }, [])

  const read = async (list: FileList | null) => {
    const chosen = [...(list ?? [])]
    if (chosen.length === 0) return
    setError('')
    setFile(null)
    try {
      if (chosen.reduce((sum, f) => sum + f.size, 0) > MAX_BYTES) throw new Error('That is more than 60 MB in total. Split it or drop columns you do not need.')
      const tables = await Promise.all(chosen.map(async (f) => {
        try { return { name: f.name, table: readTable(f.name, await f.text()) } }
        catch (reason) { throw new Error(`${f.name}: ${(reason as Error).message}`) }
      }))
      const table = joinTables(tables)
      setMapping(tableMapping(table))
      setFile({ name: chosen.length === 1 ? chosen[0].name : `${chosen.length} files`, table })
    } catch (reason) { setError((reason as Error).message) }
  }
  const missing = file ? REQUIRED.filter((f) => mapping[f] === undefined) : []
  const ready = missing.length === 0
  const result = useMemo((): ImportResult | null => (file && ready ? importTable(file.table, mapping) : null), [file, ready, mapping])
  const found = useMemo(() => {
    const brands = new Map<string, { total: number; cityless: number }>()
    for (const { brand, city } of result?.places ?? []) {
      const entry = brands.get(brand) ?? { total: 0, cityless: 0 }
      entry.total += 1
      if (!city) entry.cityless += 1
      brands.set(brand, entry)
    }
    return [...brands].map(([brand, counts]) => ({ brand, ...counts })).sort((a, b) => a.brand.localeCompare(b.brand))
  }, [result])
  const chains = useMemo(() => formatsOfOneChain(found.map((b) => b.brand)), [found])
  const rename = (changes: Renames) => onRename({ ...renames, ...changes })
  const errors = result?.issues.filter((i) => i.level === 'error') ?? []
  const warnings = result?.issues.filter((i) => i.level === 'warning') ?? []
  const load = (as: 'current' | 'earlier') => onLoad({ name: file!.name, places: renameBrands(result!.places, renames) }, as)

  return (
    <dialog ref={dialog} onClose={onClose} onClick={(e) => { if (e.target === e.currentTarget) dialog.current?.close() }} aria-labelledby="data-title">
      <div className="body">
      <header><h1 id="data-title">Data</h1><button className="close" aria-label="Close" onClick={() => dialog.current?.close()}>×</button></header>
      <p>Open: <strong>{current.name}</strong>, {count(current.places.length, 'place')}.{current.bundled === 'open' && <> Collected by <a href="https://www.alltheplaces.xyz/" target="_blank" rel="noreferrer noopener">All the Places</a> on 19 December 2026 and released under CC0. Not affiliated with any of the brands.</>}{earlier && <> Compared with <strong>{earlier.name}</strong>, {count(earlier.places.length, 'place')}.</>}</p>
      <label className={over ? 'drop over' : 'drop'}
        onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); void read(e.dataTransfer.files) }}>
        <strong><u>Choose GeoJSON or CSV files</u>, or drop them here</strong>
        <span>Pick several at once if each brand has its own file. They are read in this browser, never uploaded, and gone when you close the tab.</span>
        <input type="file" name="files" multiple accept=".csv,.tsv,.txt,.json,.geojson" onChange={(e) => { const input = e.target; void read(e.target.files).then(() => { input.value = '' }) }} />
      </label>
      {error && <p className="warn" role="alert">{error}</p>}

      {file && (
        <>
          <h2>Columns in {file.name}</h2>
          <div className="mapping">
            {FIELDS.filter((f) => file.table.kind === 'csv' || (f !== 'lng' && f !== 'lat')).map((field) => (
              <label key={field}>{LABELS[field]}{REQUIRED.includes(field) && ' (required)'}
                <select name={field} value={mapping[field] ?? ''} onChange={(e) => setMapping({ ...mapping, [field]: e.target.value || undefined })}>
                  <option value="">Not in the file</option>
                  {file.table.columns.filter((c) => !c.startsWith('$')).map((c) => <option key={c}>{c}</option>)}
                </select>
              </label>
            ))}
          </div>
          {missing.length > 0 && <p className="warn" role="alert">Choose a column for: {missing.map((f) => LABELS[f].toLowerCase()).join(', ')}.</p>}
        </>
      )}

      {result && (
        <div data-testid="import-report" role="status">
          <h2>{count(result.places.length, 'row')} of {result.total.toLocaleString('en')} can be loaded</h2>
          {errors.length > 0 && <p className="warn">{count(errors.length, 'row')} left out because of an error.</p>}
          {warnings.length > 0 && <p className="note">{count(warnings.length, 'warning')}. These rows are kept.</p>}
          {result.issues.length > 0 && (
            <ul className="issues">
              {summarise(result.issues).map((s) => <li key={s.level + s.message} className={s.level}><b>{s.count.toLocaleString('en')}</b> {s.message}</li>)}
            </ul>
          )}
          {result.issues.length > 0 && (
            <details>
              <summary>Row by row</summary>
              <ul className="issues">
              {[...errors, ...warnings].slice(0, LISTED).map((issue, i) => (
                <li key={i} className={issue.level}><b>{issue.level === 'error' ? 'Error' : 'Warning'}, {issue.file && `${issue.file}, `}row {issue.row}</b> {issue.id && !issue.id.startsWith('auto:') && <>ID <code>{issue.id}</code>:</>} {issue.message}</li>
              ))}
              {result.issues.length > LISTED && <li>And {result.issues.length - LISTED} more. Save the list to see all of them.</li>}
              </ul>
            </details>
          )}
          {result.issues.length > 0 && (
            <button className="link" onClick={() => download('import-report.csv', toCsv([
              ['level', 'file', 'row', 'id', 'message'], ...result.issues.map((i) => [i.level, i.file, i.row, i.id, i.message]),
            ]), 'text/csv')}>Save this list as CSV</button>
          )}
          {found.length > 0 && (
            <details open={chains.size > 0 || found.some((b) => b.cityless > b.total / 20)}>
              <summary>{count(found.length, 'brand')} found. Rename or join them</summary>
              <p className="note">Give two brands the same name and they count as one.</p>
              {[...chains].map(([first, members]) => (
                <p key={first} className="line">
                  <span>{members.join(', ')}</span>
                  <button className="link" onClick={() => rename(Object.fromEntries(members.map((m) => [m, first])))}>Join as {first}</button>
                </p>
              ))}
              <ul className="names">
                {found.slice(0, LISTED).map(({ brand, total, cityless }) => (
                  <li key={brand}>
                    <input name={`brand-${brand}`} aria-label={`Name for ${brand}`} value={renames[brand] ?? brand} onChange={(e) => rename({ [brand]: e.target.value })} />
                    <span>{count(total, 'place')}{cityless > 0 && `, ${cityless} without a city`}</span>
                  </li>
                ))}
              </ul>
            </details>
          )}
          {result.places.length > 0 && (
            <div className="line">
              <button className="button" onClick={() => load('current')}>Open this data</button>
              <button className="button quiet" onClick={() => load('earlier')}>Use as the earlier snapshot</button>
            </div>
          )}
        </div>
      )}

      <footer>
        <span className="note">No data yet? <a href="https://www.alltheplaces.xyz/" target="_blank" rel="noreferrer noopener">All the Places</a> publishes store lists of many brands under CC0. Its GeoJSON files open here, and rows that cannot be used are named.</span>
        <button className="link" onClick={() => download('template.csv', TEMPLATE, 'text/csv')}>Get a CSV template</button>
        <button className="link" onClick={() => download('places.geojson', toGeoJson(current.places), 'application/geo+json')}>Save open data as GeoJSON</button>
        <a href="./case-study.html">Case study: next door by choice, or by chance?</a>
        {import.meta.env.PROD && <a href="./third-party-licences.txt" target="_blank" rel="noreferrer">Licences of the parts</a>}
        {import.meta.env.PROD && <a href="./NOTICE.txt" target="_blank" rel="noreferrer">Credits and notice</a>}
        {current.bundled !== 'open' && <button className="link" onClick={() => onBundled('open')}>Go back to the open watch data</button>}
        {current.bundled !== 'example' && <button className="link" onClick={() => onBundled('example')}>Open the invented example with two dates</button>}
      </footer>
      </div>
    </dialog>
  )
}
