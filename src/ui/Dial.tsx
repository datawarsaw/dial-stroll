import { slotAngles } from '../core/dial.ts'

interface Props { present: ReadonlySet<string>; brands: readonly string[]; focus: string; size?: number; children?: string }

/** The same ring as on the map, for lists. Hovering a segment names its brand. */
export function Dial({ present, brands, focus, size = 44, children }: Props) {
  const mid = size / 2
  const radius = mid - 4
  const arc = (slot: number): string => {
    const [start, end] = slotAngles(slot, brands.length)
    const at = (angle: number) => `${mid + radius * Math.cos(angle)} ${mid + radius * Math.sin(angle)}`
    return brands.length === 1
      ? `M ${mid} ${mid - radius} A ${radius} ${radius} 0 1 1 ${mid - 0.01} ${mid - radius}`
      : `M ${at(start)} A ${radius} ${radius} 0 ${end - start > Math.PI ? 1 : 0} 1 ${at(end)}`
  }
  return (
    <svg className="dial" width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      {brands.map((brand, slot) => (
        <path key={brand} d={arc(slot)} fill="none"
          className={`${present.has(brand) ? 'here' : 'gone'}${brand === focus ? ' focus' : ''}`}>
          <title>{`${brand}: ${present.has(brand) ? 'listed' : 'not listed'}`}</title>
        </path>
      ))}
      {children && <text x={mid} y={mid} dy="0.35em" textAnchor="middle">{children}</text>}
    </svg>
  )
}
