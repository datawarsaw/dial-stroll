import { useEffect, useState } from 'react'
import { importTable, readTable, tableMapping } from '../core/importer.ts'
import type { Place } from '../core/types.ts'

export function usePlaces(): { places: Place[] | null; failure: string } {
  const [places, setPlaces] = useState<Place[] | null>(null)
  const [failure, setFailure] = useState('')
  useEffect(() => {
    fetch(new URL('data/watches.geojson', document.baseURI))
      .then((r) => { if (!r.ok) throw new Error(`The data did not load (status ${r.status}).`); return r.text() })
      .then((text) => { const table = readTable('watches.geojson', text); setPlaces(importTable(table, tableMapping(table)).places) })
      .catch((e: Error) => setFailure(e.message))
  }, [])
  return { places, failure }
}
