import { bit, type TagValues } from '../engine'
import type { ControlState, Device, PlantState } from './io'

interface Props {
  devices: Device[]
  controls: ControlState
  values: TagValues
  machine: PlantState
  onPress: (tag: string, down: boolean) => void
  onSwitch: (tag: string, on: boolean | number) => void
}

/** The machine the program controls: buttons and switches to touch, lamps and motors to watch. */
export function MachineView({ devices, controls, values, machine, onPress, onSwitch }: Props) {
  return (
    <div className="machine" aria-label="Machine">
      {devices.map((d) => {
        const on = bit(values, d.tag)
        switch (d.kind) {
          case 'pushbutton':
          case 'stopbutton': {
            const held = controls.held.has(d.tag)
            return (
              <div key={d.tag} className="device">
                <button
                  className={`pushbutton ${d.kind === 'stopbutton' ? 'red' : 'green'}${held ? ' held' : ''}`}
                  aria-label={`${d.label} button (hold to press)`}
                  aria-pressed={held}
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId)
                    onPress(d.tag, true)
                  }}
                  onPointerUp={() => onPress(d.tag, false)}
                  onPointerCancel={() => onPress(d.tag, false)}
                  onKeyDown={(e) => (e.key === ' ' || e.key === 'Enter') && !e.repeat && onPress(d.tag, true)}
                  onKeyUp={() => onPress(d.tag, false)}
                />
                <span className="device-label">{d.label}</span>
                <span className="device-sub">{held ? 'pressed' : 'hold to press'}</span>
              </div>
            )
          }
          case 'switch': {
            const pos = bit(controls.switches, d.tag)
            return (
              <div key={d.tag} className="device">
                <button
                  className={`selector${pos ? ' on' : ''}`}
                  role="switch"
                  aria-checked={pos}
                  aria-label={`${d.label} switch`}
                  onClick={() => onSwitch(d.tag, !pos)}
                >
                  <span className="knob" />
                </button>
                <span className="device-label">{d.label}</span>
                <span className="device-sub">{pos ? 'ON' : 'OFF'}</span>
              </div>
            )
          }
          case 'lamp':
            return (
              <div key={d.tag} className="device">
                <span className={`pilot ${d.color ?? 'green'}${on ? ' on' : ''}`} role="img" aria-label={`${d.label} lamp ${on ? 'on' : 'off'}`} />
                <span className="device-label">{d.label}</span>
                <span className="device-sub">{on ? 'ON' : 'OFF'}</span>
              </div>
            )
          case 'dial': {
            const v = Number(controls.switches[d.tag] ?? d.min ?? 0)
            return (
              <div key={d.tag} className="device dial">
                <input
                  type="range"
                  min={d.min ?? 0}
                  max={d.max ?? 100}
                  step={d.step ?? 1}
                  value={v}
                  aria-label={d.label}
                  onChange={(e) => onSwitch(d.tag, Number(e.target.value))}
                />
                <span className="device-label">{d.label}</span>
                <span className="device-sub">
                  {v} {d.unit}
                </span>
              </div>
            )
          }
          case 'display': {
            const v = Number(values[d.tag] ?? 0)
            return (
              <div key={d.tag} className="device">
                <span className="counter-display" role="img" aria-label={`${d.label}: ${v} ${d.unit ?? ''}`}>
                  {Number.isInteger(v) ? v : v.toFixed(1)}
                </span>
                <span className="device-label">{d.label}</span>
                <span className="device-sub">{d.unit}</span>
              </div>
            )
          }
          case 'tank': {
            const level = ((machine[d.tag] ?? 0) / (d.full ?? 100)) * 100
            return (
              <div key={d.tag} className="device">
                <svg className="tank" viewBox="0 0 60 90" role="img" aria-label={`${d.label} ${Math.round(level)}% full`}>
                  <rect x="4" y="4" width="52" height="82" rx="6" className="tank-shell" />
                  <rect x="6" y={84 - (78 * level) / 100} width="48" height={(78 * level) / 100} className="tank-liquid" />
                  <line x1="0" x2="10" y1={84 - 78 * 0.9} y2={84 - 78 * 0.9} className="tank-mark" />
                  <line x1="0" x2="10" y1={84 - 78 * 0.1} y2={84 - 78 * 0.1} className="tank-mark" />
                  <text x="14" y={87 - 78 * 0.9} className="tank-label">H</text>
                  <text x="14" y={87 - 78 * 0.1} className="tank-label">L</text>
                </svg>
                <span className="device-label">{d.label}</span>
                <span className="device-sub">{Math.round(level)}% full</span>
              </div>
            )
          }
          case 'counter': {
            const acc = Number(values[`${d.tag}.ACC`] ?? 0)
            return (
              <div key={d.tag} className="device">
                <span className="counter-display" role="img" aria-label={`${d.label}: ${acc}`}>
                  {acc}
                </span>
                <span className="device-label">{d.label}</span>
                <span className="device-sub">counted</span>
              </div>
            )
          }
          case 'drive': {
            const hz = (machine.freq ?? 0) / 100
            const state = machine.faulted ? `FAULT F${machine.code}` : machine.running ? 'RUN' : 'STOP'
            return (
              <div key={d.tag} className="device">
                <span className={`drive-keypad${machine.faulted ? ' faulted' : ''}`} role="img" aria-label={`${d.label}: ${state}, ${hz.toFixed(1)} hertz`}>
                  <span className="drive-hz">{hz.toFixed(1)} Hz</span>
                  <span className="drive-state">{state}</span>
                </span>
                <span className="device-label">{d.label}</span>
                <span className="device-sub">drive keypad</span>
              </div>
            )
          }
          case 'motor':
            return (
              <div key={d.tag} className="device">
                <svg className={`motor${on ? ' on' : ''}`} viewBox="-30 -30 60 60" role="img" aria-label={`${d.label} ${on ? 'running' : 'stopped'}`}>
                  <circle r="28" className="motor-ring" />
                  <g className="blades">
                    <path d="M0 0 C 6 -8, 6 -20, 0 -24 C -4 -16, -4 -8, 0 0Z" />
                    <path d="M0 0 C 6 -8, 6 -20, 0 -24 C -4 -16, -4 -8, 0 0Z" transform="rotate(120)" />
                    <path d="M0 0 C 6 -8, 6 -20, 0 -24 C -4 -16, -4 -8, 0 0Z" transform="rotate(240)" />
                  </g>
                  <circle r="4" className="hub" />
                </svg>
                <span className="device-label">{d.label}</span>
                <span className="device-sub">{on ? 'running' : 'stopped'}</span>
              </div>
            )
        }
      })}
    </div>
  )
}
