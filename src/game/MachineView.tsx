import type { TagValues } from '../engine'
import type { ControlState, Device } from './io'

interface Props {
  devices: Device[]
  controls: ControlState
  values: TagValues
  onPress: (tag: string, down: boolean) => void
  onSwitch: (tag: string, on: boolean) => void
}

/** The machine the program controls: buttons and switches to touch, lamps and motors to watch. */
export function MachineView({ devices, controls, values, onPress, onSwitch }: Props) {
  return (
    <div className="machine" aria-label="Machine">
      {devices.map((d) => {
        const on = values[d.tag] ?? false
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
            const pos = controls.switches[d.tag] ?? false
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
