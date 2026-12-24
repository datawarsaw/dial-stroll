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
  precision: Precision
  source: string
  capturedAt: string
  at: LngLat
}

export interface Dataset {
  name: string
  /** True for the bundled fictional data, so the interface can say so everywhere. */
  synthetic: boolean
  places: Place[]
}
