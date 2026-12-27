import { slotAngles, type DialPlan } from '../core/dial.ts'

/** The ring with its brands written beside it: how to read every other ring. */
export function DialKey({ plan, focus }: { plan: DialPlan; focus: string }) {
  const [x, y, r] = [130, 33, 15]
  return (
    <svg className="dial-key" width="260" height="66" viewBox="0 0 260 66" role="img" aria-label={`Clockwise from the top: ${[...plan.slots.keys()].join(', ')}`}>
      {[...plan.slots].map(([brand, slot]) => {
        const [a, b] = slotAngles(slot, plan.size)
        const mid = (a + b) / 2
        const side = Math.cos(mid)
        const tone = brand === focus ? 'focus' : undefined
        return (
          <g key={brand}>
            <path className={tone} d={`M ${x + r * Math.cos(a)} ${y + r * Math.sin(a)} A ${r} ${r} 0 0 1 ${x + r * Math.cos(b)} ${y + r * Math.sin(b)}`} />
            <text className={tone} x={x + side * (r + 9)} y={y + Math.sin(mid) * (r + 11) + 4} textAnchor={Math.abs(side) < 0.3 ? 'middle' : side > 0 ? 'start' : 'end'}>{brand}</text>
          </g>
        )
      })}
    </svg>
  )
}
