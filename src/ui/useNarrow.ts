import { useSyncExternalStore } from 'react'

const phone = matchMedia('(max-width: 820px)')
const watch = (changed: () => void) => { phone.addEventListener('change', changed); return () => phone.removeEventListener('change', changed) }

/** True on a phone. The width is the one in styles.css. */
export const useNarrow = (): boolean => useSyncExternalStore(watch, () => phone.matches)
