import { holm, type Colocation, type PairResult } from '../core/colocation.ts'

export type Verdict = 'more' | 'less' | 'unclear'

/** A pair counts as a finding only after the correction for trying every pair. */
export function verdicts(result: Colocation): Verdict[] {
  return holm(result.pairs.map((p) => p.p)).map((p, i) => (p > 0.05 ? 'unclear' : result.pairs[i].observed > result.pairs[i].expected ? 'more' : 'less'))
}
export const VERDICT = { more: 'More often than chance', less: 'Less often than chance', unclear: 'No clear difference' } as const

export const pairName = (p: PairResult) => `${p.pair[0]} and ${p.pair[1]}`
export const list = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`)

/** One sentence for the whole test, written from its results so that it cannot disagree with them. */
export function summary(result: Colocation): string {
  const found = verdicts(result)
  const names = (which: Verdict) => result.pairs.filter((_, i) => found[i] === which).map(pairName)
  const [more, less] = [names('more'), names('less')]
  if (!more.length && !less.length) return `None of the ${result.pairs.length} pairs differs clearly from chance.`
  const part = (which: string[], word: string) => {
    if (which.length > 2) return `${which.length} of ${result.pairs.length} pairs stand side by side ${word} often than chance`
    return `${which.length === 1 ? which[0] : which.join(', and ')} stand side by side ${word} often than chance`
  }
  const text = [more.length ? part(more, 'more') : '', less.length ? part(less, 'less') : ''].filter(Boolean).join('. ')
  return `${text}.`
}
