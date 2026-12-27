import { useEffect, useState } from 'react'
import type { Chance, Colocation } from '../core/colocation.ts'
import type { Place } from '../core/types.ts'

/** Fixed, so that everyone who opens the same data sees the same figures. */
export const SEED = 1
export const DEALS = 1999

export function useColocation(places: readonly Place[] | null, radiusKm: number, chance: Chance): { result: Colocation | null; failed: boolean } {
  const [state, setState] = useState<{ key: unknown[]; result: Colocation | null; failed: boolean }>({ key: [], result: null, failed: false })
  useEffect(() => {
    if (!places) return
    const key = [places, radiusKm, chance]
    const worker = new Worker(new URL('../core/colocation.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = ({ data }: MessageEvent<Colocation>) => { setState({ key, result: data, failed: false }); worker.terminate() }
    worker.onerror = () => { setState({ key, result: null, failed: true }); worker.terminate() }
    // Only what the count needs, so nothing else is copied.
    worker.postMessage({ places: places.map(({ id, brand, country, city, at, precision }) => ({ id, brand, country, city, at, precision })), ask: { radiusKm, chance, deals: DEALS, seed: SEED } })
    return () => worker.terminate()
  }, [places, radiusKm, chance])
  // An answer to an earlier question is not an answer to this one.
  const mine = state.key[0] === places && state.key[1] === radiusKm && state.key[2] === chance
  return mine ? state : { result: null, failed: false }
}
