import type { SubsystemId } from '../../data/carSpecs'

/**
 * Instrument-cluster tell-tale pictograms (ISO 2575 style) used instead of
 * text labels. Each one lights up in its real dashboard colour when active.
 */
export const TELLTALE_COLOR: Record<SubsystemId, string> = {
  engine: '#ffad1f', // check-engine amber
  cabin: '#ff3b3b', // seat-belt red
  wheels: '#ffad1f', // TPMS amber
  chassis: '#ffad1f', // ESP amber
  fuel_tank: '#ffad1f', // low-fuel amber
  lights: '#3d8bff', // high-beam blue
}

function Paths({ id }: { id: SubsystemId }) {
  switch (id) {
    case 'engine':
      return (
        <path d="M8.5 5h6M11.5 5v3M7 8h8l2 2.5h1.5V9H21v9h-2.5v-1.5H17L14.5 19h-5L7 16.5ZM7 11H4.5V9.5H3v6h1.5V14H7" />
      )
    case 'cabin':
      return (
        <>
          <circle cx="10" cy="4.2" r="1.9" />
          <path d="M8.6 8.2 10.3 14.5H15.6L17.4 20.5M6.4 8.6 7.9 17.2H13" />
          <path d="M7.2 9.3 14.8 13.6" strokeWidth={2.4} />
        </>
      )
    case 'wheels':
      return (
        <>
          <path d="M6.2 18.6C3.6 15 3.7 8.3 7.2 4.6M17.8 18.6c2.6-3.6 2.5-10.3-1-14M4.8 19.4h14.4M7.6 19.4v1.8M10.5 19.4v1.8M13.5 19.4v1.8M16.4 19.4v1.8M12 7.8v6" />
          <circle cx="12" cy="16.6" r="0.5" fill="currentColor" />
        </>
      )
    case 'chassis':
      return (
        <path d="M4.5 13.5 6.3 7.3q.4-1.3 1.6-1.3h8.2q1.2 0 1.6 1.3l1.8 6.2v3h-15ZM6.5 10.5h11M6.3 16.5v2M17.7 16.5v2M8.8 23c-1.7-1.3 1.7-2.2 0-3.6M15.2 23c1.7-1.3-1.7-2.2 0-3.6" />
      )
    case 'fuel_tank':
      return (
        <path d="M5 20V5.5A1.5 1.5 0 0 1 6.5 4h6A1.5 1.5 0 0 1 14 5.5V20M3.5 20h12M7 7h5v4H7ZM14 9.5h1.5a1.5 1.5 0 0 1 1.5 1.5v5.5a1.25 1.25 0 0 0 2.5 0V8.5L17.2 6" />
      )
    case 'lights':
      return (
        <>
          <path d="M13.2 6c4.6 0 7.6 2.6 7.6 6s-3 6-7.6 6c-.9 0-1.4-.5-1.4-1.4V7.4c0-.9.5-1.4 1.4-1.4Z" fill="currentColor" fillOpacity={0.25} />
          <path d="M2.8 7.6h6.4M2.8 10.5h6.4M2.8 13.5h6.4M2.8 16.4h6.4" />
        </>
      )
  }
}

export function Telltale({ id, lit, size = 22 }: { id: SubsystemId; lit?: boolean; size?: number }) {
  const color = TELLTALE_COLOR[id]
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      style={{
        color: lit ? color : undefined,
        filter: lit ? `drop-shadow(0 0 4px ${color}) drop-shadow(0 0 10px ${color}66)` : undefined,
        transition: 'color .25s, filter .25s',
      }}
    >
      <Paths id={id} />
    </svg>
  )
}
