import { useEffect, useRef, useState } from 'react'
import { FIELDS, importTable, readTable, tableMapping, toGeoJson, type Field, type ImportResult, type Mapping, type Table } from '../core/importer.ts'
import type { Dataset } from '../core/types.ts'
import { count, download } from './format.ts'

const LABELS: Record<Field, string> = {
  id: 'ID', brand: 'Brand', name: 'Name', country: 'Country', city: 'City', precision: 'Precision',
  source: 'Source', capturedAt: 'Captured on', lng: 'Longitude', lat: 'Latitude',
}
const REQUIRED: Field[] = ['brand', 'lng', 'lat']
const TEMPLATE = `id,brand,name,country,city,precision,source,capturedAt,longitude,latitude
north-001,Northwind,Northwind Centrum,Poland,Warsaw,address,https://example.com/stores/1,2026-12-01,21.0122,52.2297
south-001,Southpaw,Southpaw Centrum,Poland,Warsaw,address,https://example.com/stores/2,2026-12-01,21.0122,52.2297
`
const MAX_BYTES = 60 * 1024 * 1024

interface Props {
  current: Dataset
  earlier: Dataset | null
  onLoad: (dataset: Dataset, as: 'current' | 'earlier') => void
  onDemo: () => void
  onClose: () => void
}

export function DataDialog({ current, earlier, onLoad, onDemo, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [file, setFile] = useState<{ name: string; table: Table } | null>(null)
  const [mapping, setMapping] = useState<Mapping>({})
  const [error, setError] = useState('')
  const [over, setOver] = useState(false)
  useEffect(() => { dialog.current?.showModal() }, [])

  const read = async (chosen: File | undefined) => {
    if (!chosen) return
    setError('')
    setFile(null)
    try {
      if (chosen.size > MAX_BYTES) throw new Error('This file is larger than 60 MB. Split it or drop columns you do not need.')
      const table = readTable(chosen.name, await chosen.text())
      setMapping(tableMapping(table))
      setFile({ name: chosen.name, table })
    } catch (reason) { setError((reason as Error).message) }
  }
  const missing = file ? REQUIRED.filter((f) => mapping[f] === undefined) : []
  const result: ImportResult | null = file && missing.length === 0 ? importTable(file.table, mapping) : null
  const errors = result?.issues.filter((i) => i.level === 'error') ?? []
  const warnings = result?.issues.filter((i) => i.level === 'warning') ?? []
  const load = (as: 'current' | 'earlier') => onLoad({ name: file!.name, synthetic: false, places: result!.places }, as)

  return (
    <dialog ref={dialog} onClose={onClose} aria-labelledby="data-title">
      <header><h1 id="data-title">Data</h1><button className="close" aria-label="Close" onClick={() => dialog.current?.close()}>×</button></header>
      <p>Open: <strong>{current.name}</strong>, {count(current.places.length, 'place')}.{earlier && <> Compared with <strong>{earlier.name}</strong>, {count(earlier.places.length, 'place')}.</>}</p>
      <label className={over ? 'drop over' : 'drop'}
        onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); void read(e.dataTransfer.files[0]) }}>
        <strong>Choose a GeoJSON or CSV file, or drop it here</strong>
        <span>The file is read in this browser and is not uploaded. It is gone when you close the tab.</span>
        <input type="file" accept=".csv,.tsv,.txt,.json,.geojson" onChange={(e) => { void read(e.target.files?.[0]); e.target.value = '' }} />
      </label>
      {error && <p className="warn" role="alert">{error}</p>}

      {file && (
        <>
          <h2>Columns in {file.name}</h2>
          <div className="mapping">
            {FIELDS.filter((f) => file.table.kind === 'csv' || (f !== 'lng' && f !== 'lat')).map((field) => (
              <label key={field}>{LABELS[field]}{REQUIRED.includes(field) && ' (required)'}
                <select value={mapping[field] ?? ''} onChange={(e) => setMapping({ ...mapping, [field]: e.target.value || undefined })}>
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
          <h2>{count(result.places.length, 'row')} of {result.total} can be loaded</h2>
          {errors.length > 0 && <p className="warn">{count(errors.length, 'row')} left out because of an error.</p>}
          {warnings.length > 0 && <p className="note">{count(warnings.length, 'warning')}. These rows are kept.</p>}
          {result.issues.length > 0 && (
            <ul className="issues">
              {[...errors, ...warnings].slice(0, 50).map((issue, i) => (
                <li key={i} className={issue.level}><b>{issue.level === 'error' ? 'Error' : 'Warning'}, row {issue.row}</b> {issue.id && !issue.id.startsWith('auto:') && <code>{issue.id}</code>} {issue.message}</li>
              ))}
              {result.issues.length > 50 && <li>And {result.issues.length - 50} more.</li>}
            </ul>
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
        <button className="link" onClick={() => download('template.csv', TEMPLATE, 'text/csv')}>Get a CSV template</button>
        <button className="link" onClick={() => download('places.geojson', toGeoJson(current.places), 'application/geo+json')}>Save open data as GeoJSON</button>
        {!current.synthetic && <button className="link" onClick={onDemo}>Go back to the demo</button>}
      </footer>
    </dialog>
  )
}
