/** How exactly a point stands for the real place. `city` means "somewhere in this city". */
export const PRECISIONS = ['address', 'street', 'venue', 'city'] as const
export type Precision = (typeof PRECISIONS)[number]

export type LngLat = [number, number]

export interface Place {
  id: string
  brand: string
  name: string
  country: string
  city: string
  address: string
  /** Names the street or mall this place is on, when the addresses would give a poor name. */
  streetName?: string
  precision: Precision
  source: string
  capturedAt: string
  at: LngLat
}

export interface Dataset {
  name: string
  /** What the app ships: `open` is real open data, `example` is invented. Missing for a user's own file. */
  bundled?: 'open' | 'example'
  places: Place[]
}
