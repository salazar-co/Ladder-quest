import type { Led } from './types'

const LED_TEXT: Record<Led, string> = {
  off: 'Off: no power, no cable, or no address',
  green: 'Solid green: connected and talking',
  'flash-green': 'Flashing green: has an address, but no connection',
  'flash-red': 'Flashing red: a connection failed or timed out',
  red: 'Solid red: a fault it can’t recover from, like a duplicate address (or “bus off” on CAN)',
}

export function LedDot({ led, label }: { led: Led; label: string }) {
  return <span className={`net-led ${led}`} role="img" aria-label={`${label}: ${LED_TEXT[led]}`} title={LED_TEXT[led]} />
}

export function LedLegend() {
  return (
    <details className="net-legend">
      <summary>What do the lights mean?</summary>
      <ul>
        {(Object.keys(LED_TEXT) as Led[]).map((l) => (
          <li key={l}>
            <LedDot led={l} label="Example" /> {LED_TEXT[l]}
          </li>
        ))}
      </ul>
    </details>
  )
}
