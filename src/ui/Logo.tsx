/** A dial whose rim runs out into a street. */
export function Mark({ size = 26 }: { size?: number }) {
  return (
    <svg className="mark" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
        <path strokeWidth="3.6" d="M29 27.5 H16 A12 12 0 1 1 28 15.5" />
        <path strokeWidth="3.2" d="M16 15.5 V8.8 M16 15.5 H20.8" />
      </g>
    </svg>
  )
}
