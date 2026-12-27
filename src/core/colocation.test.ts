import assert from 'node:assert/strict'
import { test } from 'node:test'
import { colocation, countPairs, dealer, holm, neighbours, pairsOf, seeded } from './colocation.ts'
import { distanceKm } from './geo.ts'
import type { Place } from './types.ts'

let next = 0
const at = (brand: string, lng: number, lat = 0, extra: Partial<Place> = {}): Place => ({
  id: `c${next++}`, brand, city: 'Q', name: brand, country: 'X', address: '', precision: 'address', source: '', capturedAt: '', at: [lng, lat], ...extra,
})
/** 100 m along the equator. */
const STEP = 0.1 / distanceKm([0, 0], [1, 0])
/** Doors in twos: each pair of doors stands alone. */
const doors = (twos: Array<[string, string]>, extra: Partial<Place> = {}) => twos.flatMap(([a, b], i) => [at(a, i * 0.1, 0, extra), at(b, i * 0.1 + STEP, 0, extra)])
const times = (n: number, two: [string, string]) => Array.from({ length: n }, () => two)

test('neighbours: the grid finds the same as comparing all with all, also far north and with a wide radius', () => {
  const random = seeded(7)
  for (const [lat, radius] of [[0, 0.15], [69, 0.15], [-45, 3]]) {
    const places = Array.from({ length: 200 }, () => at('A', 10 + random() * 0.08, lat + random() * 0.03))
    const slow = places.map((p, i) => places.flatMap((q, j) => (i !== j && distanceKm(p.at, q.at) <= radius ? [j] : [])))
    assert.deepEqual(neighbours(places, radius).map((n) => n.toSorted((a, b) => a - b)), slow)
    assert.ok(slow.some((n) => n.length))
  }
})
test('the count takes shops of either brand once, however many neighbours they have', () => {
  const places = [at('A', 0), at('B', STEP), at('B', STEP / 2), at('C', 1)]
  assert.deepEqual(countPairs([0, 1, 1, 2], neighbours(places, 0.15), 3, pairsOf(['A', 'B', 'C'])), [3, 0, 0])
})
test('a deal keeps the number of shops of each brand in every country, and in every city when asked', () => {
  const places = [...doors([['A', 'B'], ['A', 'C'], ['B', 'C']], { city: 'Q' }), ...doors([['A', 'A'], ['B', 'A']], { city: 'R' }).map((p): Place => ({ ...p, at: [p.at[0] + 3, 0] })), ...doors([['C', 'C']], { country: 'Y' })]
  const brands = ['A', 'B', 'C']
  const near = neighbours(places, 0.15)
  const tally = (label: ArrayLike<number>, key: (p: Place) => string) => places.map((p, i) => `${key(p)}${brands[label[i]]}`).sort().join()
  const own = (label: ArrayLike<number>) => near.reduce((n, others, i) => n + others.filter((j) => label[j] === label[i]).length, 0)
  const real = places.map((p) => brands.indexOf(p.brand))
  for (const chance of ['free', 'apart', 'city'] as const) {
    const key = (p: Place) => (chance === 'city' ? p.country + p.city : p.country)
    const deal = dealer(places, near, brands, chance, seeded(3))
    for (let i = 0; i < 50; i += 1) {
      const label = deal.next()
      assert.equal(tally(label, key), tally(real, key))
      if (chance !== 'free') assert.ok(own(label) <= own(real))
    }
  }
})
test('two brands always together stand out, and two that never meet do too', () => {
  const { pairs } = colocation(doors([...times(20, ['A', 'B']), ...times(20, ['C', 'D'])]), { radiusKm: 0.15, chance: 'apart', deals: 499, seed: 1 })
  const get = (a: string, b: string) => pairs.find((p) => p.pair[0] === a && p.pair[1] === b)!
  assert.equal(get('A', 'B').observed, 40)
  assert.ok(get('A', 'B').expected < 25 && get('A', 'B').p <= 0.01)
  assert.equal(get('A', 'C').observed, 0)
  assert.ok(get('A', 'C').expected > 8 && get('A', 'C').p <= 0.01)
})
test('the free deal finds a pattern where there is none, and the stricter one does not', () => {
  // Three brands meet each other equally often and never themselves.
  const places = doors([...times(20, ['A', 'B']), ...times(20, ['A', 'C']), ...times(20, ['B', 'C'])])
  const run = (chance: 'free' | 'apart') => colocation(places, { radiusKm: 0.15, chance, deals: 999, seed: 1 }).pairs
  for (const p of run('free')) assert.ok(p.observed / p.expected > 1.3 && p.p < 0.05)
  for (const p of run('apart')) assert.ok(Math.abs(p.observed / p.expected - 1) < 0.05 && p.p > 0.2)
})
test('the same seed gives the same figures, and the histogram holds every deal', () => {
  const places = doors([...times(5, ['A', 'B']), ...times(5, ['B', 'C']), ...times(5, ['A', 'A'])])
  const ask = { radiusKm: 0.15, chance: 'free', deals: 99, seed: 4 } as const
  const one = colocation(places, ask)
  assert.deepEqual(one, colocation(places, ask))
  for (const p of one.pairs) {
    assert.equal(p.histogram.counts.reduce((a, b) => a + b), 99)
    assert.ok(p.low <= p.expected && p.expected <= p.high)
  }
})
test('a point that stands for a city is left out', () => {
  const result = colocation([at('A', 0), at('B', 0, 0, { precision: 'city' }), at('B', STEP)], { radiusKm: 0.15, chance: 'free', deals: 19, seed: 1 })
  assert.equal(result.shops, 2)
})
test('Holm: the smallest is multiplied the most, and the order is kept', () => {
  assert.deepEqual(holm([0.01, 0.04, 0.03]).map((p) => Math.round(p * 100) / 100), [0.03, 0.06, 0.06])
  assert.deepEqual(holm([0.9, 0.8]), [1, 1])
})
test('shops next to each other share a city, however it is written, and other cities stay apart', () => {
  const two = (a: string, b: string, lng: number) => [at('A', lng, 0, { city: a }), at('B', lng + STEP, 0, { city: b })]
  const places = [...two('S\u00e3o Paulo', 'Sao Paulo', 0), ...two('Toronto', 'North York', 5), at('B', 9, 0, { city: 'Alone' })]
  const deal = dealer(places, neighbours(places, 0.15), ['A', 'B'], 'city', seeded(2))
  const seen = [new Set<number>(), new Set<number>(), new Set<number>()]
  for (let i = 0; i < 60; i += 1) { const label = deal.next(); seen[0].add(label[0]); seen[1].add(label[2]); seen[2].add(label[4]) }
  assert.deepEqual(seen.map((s) => s.size), [2, 2, 1])
})
