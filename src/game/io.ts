import type { TagDefinition, TagValues } from '../engine'

export type IoKind = 'input' | 'output' | 'internal'

/** A tag plus how it connects to the (simulated) outside world. */
export interface IoTag extends TagDefinition {
  io: IoKind
  /** Input only: a push button (on while held) rather than a switch. */
  momentary?: boolean
  /** Input only: the contact is closed (ON) when the button is NOT pressed. */
  normallyClosed?: boolean
  /** Input only: driven by the machine simulation (e.g. a level switch), not by a control. */
  sensor?: boolean
}

/**
 * A simulated machine with physical state (a tank level, a box position)
 * that reacts to the program's outputs and drives sensor inputs.
 */
export interface Plant {
  initial: PlantState
  /** Advance the machine by `dt` ms, given the controller's outputs. */
  step: (state: PlantState, outputs: TagValues, dt: number) => PlantState
  /** Sensor inputs the controller reads in this state. */
  sensors: (state: PlantState) => TagValues
}

export type PlantState = Record<string, number>

/** What the player can see and touch on a machine. */
export type DeviceKind = 'pushbutton' | 'stopbutton' | 'switch' | 'lamp' | 'motor' | 'tank' | 'counter' | 'dial' | 'display' | 'drive'

export interface Device {
  /** The tag shown or driven. For a tank this is the plant state key; for a drive, its name. */
  tag: string
  kind: DeviceKind
  label: string
  /** Lamp colour. */
  color?: 'green' | 'red' | 'amber'
  /** Dial range, and units for dials and displays. */
  min?: number
  max?: number
  step?: number
  unit?: string
  /** Tank: maximum of the plant value (default 100). */
  full?: number
}

/** State of the physical controls: buttons being held, switch positions. */
export interface ControlState {
  held: ReadonlySet<string>
  switches: TagValues
}

export const NO_CONTROLS: ControlState = { held: new Set(), switches: {} }

/** Input image the controller reads, from the state of the controls. */
export function inputsFrom(tags: IoTag[], controls: ControlState): TagValues {
  const inputs: TagValues = {}
  for (const tag of tags) {
    if (tag.io !== 'input' || tag.sensor) continue
    if (tag.type === 'DINT' || tag.type === 'REAL') {
      // Analog input set by a dial on the machine.
      inputs[tag.name] = Number(controls.switches[tag.name] ?? 0)
    } else if (tag.momentary) {
      const pressed = controls.held.has(tag.name)
      inputs[tag.name] = tag.normallyClosed ? !pressed : pressed
    } else {
      inputs[tag.name] = controls.switches[tag.name] ?? false
    }
  }
  return inputs
}

/** Names of whole-number (DINT) tags, so the engine can round values written to them. */
export const integerTags = (tags: IoTag[]): Set<string> => new Set(tags.filter((t) => t.type === 'DINT').map((t) => t.name))
