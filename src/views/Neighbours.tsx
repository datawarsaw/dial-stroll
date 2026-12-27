import type { Place } from '../core/types.ts'
import { VERDICT, verdicts } from '../study/words.ts'
import { useColocation } from '../ui/useColocation.ts'

/** Whether the picked pair stands side by side more than chance gives. The case study explains the method. */
export function Neighbours({ places, pair }: { places: readonly Place[]; pair: [string, string] }) {
  const { result, failed } = useColocation(places, 0.15, 'apart')
  const index = result?.pairs.findIndex((p) => p.pair.includes(pair[0]) && p.pair.includes(pair[1])) ?? -1
  const p = result?.pairs[index]
  return (
    <div className="beside" data-testid="neighbours">
      {failed ? <p className="note">This test did not run in your browser.</p>
        : !result ? <p className="note" role="status">Comparing with chance</p>
          : !p ? <p className="note">These two have no exact locations to compare.</p>
            : <>
              <p><strong>{VERDICT[verdicts(result)[index]]}.</strong> {p.observed} of their shops have the other brand within 150 m. Chance gives about {Math.round(p.expected)}, mostly between {p.low} and {p.high}.</p>
              <p className="note">Chance here means the same shops with the brand names dealt out again within each country, with no more neighbours of one brand than now, {result.deals.toLocaleString('en')} times. All of the data counts, whatever country is picked. <a href="./case-study.html">How this works, and where it misleads</a></p>
            </>}
    </div>
  )
}
