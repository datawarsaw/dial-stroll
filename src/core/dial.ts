/**
 * The dial: every brand keeps one fixed position on a ring, like an hour.
 * The position carries the identity, so the ring reads without a colour per brand.
 */
export const MAX_POSITIONS = 24

export interface DialPlan { slots: Map<string, number>; size: number }

/**
 * Alphabetical, so a brand keeps its hour when filters change. Past 24, the smallest share the
 * last one, but never the focus brand: a shared position must not claim that it is present.
 */
export function assignPositions(counts: ReadonlyMap<string, number>, focus: string): DialPlan {
  const byName = [...counts.keys()].sort((a, b) => a.localeCompare(b))
  if (byName.length <= MAX_POSITIONS) {
    return { slots: new Map(byName.map((b, i) => [b, i])), size: Math.max(byName.length, 1) }
  }
  const kept = new Set([...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).filter(([b]) => b !== focus).slice(0, MAX_POSITIONS - 2).map(([b]) => b)).add(focus)
  let next = 0
  const slots = new Map<string, number>()
  for (const brand of byName) if (kept.has(brand)) slots.set(brand, next++)
  for (const brand of byName) if (!kept.has(brand)) slots.set(brand, MAX_POSITIONS - 1)
  return { slots, size: MAX_POSITIONS }
}

/** Start and end angle of a position in radians, clockwise from twelve o'clock. */
export function slotAngles(slot: number, size: number): [number, number] {
  const step = (2 * Math.PI) / size
  const gap = size > 1 ? Math.min(0.09, step * 0.22) : 0
  const mid = slot * step - Math.PI / 2
  return [mid - step / 2 + gap / 2, mid + step / 2 - gap / 2]
}

export function monogram(brand: string): string {
  const words = brand.replace(/[^\p{L}\p{N} ]/gu, '').split(' ').filter(Boolean)
  const letters = words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? '?').slice(0, 2)
  return letters[0].toUpperCase() + letters.slice(1).toLowerCase()
}
