import { slotAngles, type DialPlan } from '../core/dial.ts'

interface Props { present: ReadonlySet<string>; plan: DialPlan; focus: string; size?: number; children?: string }

/** The same ring as on the map, for lists. Hovering a segment names its brand. */
export function Dial({ present, plan, focus, size = 44, children }: Props) {
  const mid = size / 2
  const radius = mid - 4
  const arc = (slot: number): string => {
    const [start, end] = slotAngles(slot, plan.size)
    const at = (angle: number) => `${mid + radius * Math.cos(angle)} ${mid + radius * Math.sin(angle)}`
    return plan.size === 1
      ? `M ${mid} ${mid - radius} A ${radius} ${radius} 0 1 1 ${mid - 0.01} ${mid - radius}`
      : `M ${at(start)} A ${radius} ${radius} 0 ${end - start > Math.PI ? 1 : 0} 1 ${at(end)}`
  }
  const positions = Array.from({ length: plan.size }, (): string[] => [])
  for (const [brand, slot] of plan.slots) positions[slot].push(brand)
  return (
    <svg className="dial" width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      {positions.map((brands, slot) => {
        const here = brands.filter((b) => present.has(b))
        return (
          <path key={slot} d={arc(slot)} fill="none" className={`${here.length ? 'here' : 'gone'}${brands.includes(focus) ? ' focus' : ''}`}>
            <title>{here.length ? `${here.join(', ')}: listed` : `${brands.length > 3 ? `${brands.length} smaller brands` : brands.join(', ')}: not listed`}</title>
          </path>
        )
      })}
      {children && <text x={mid} y={mid} dy="0.35em" textAnchor="middle">{children}</text>}
    </svg>
  )
}
