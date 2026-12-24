import type { City } from '../core/cities.ts'

/** What a brand's presence is counted by. */
export type Unit = 'streets' | 'cities'
export const WORDS: Record<Unit, [one: string, many: string]> = { streets: ['street', 'streets'], cities: ['city', 'cities'] }
export const whereabouts = (c: City): string => [c.town && c.town !== c.label ? c.town : '', c.country].filter(Boolean).join(', ')
