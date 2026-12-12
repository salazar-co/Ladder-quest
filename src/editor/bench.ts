import { OTE, XIC, branch, rung, type Program, type TagDefinition, type TagValues } from '../engine'

export type IoKind = 'input' | 'output' | 'internal'

export interface BenchTag extends TagDefinition {
  io: IoKind
  /** Input only: a push button (on while held) rather than a switch. */
  momentary?: boolean
  /** Input only: the contact is closed (ON) when the button is NOT pressed. */
  normallyClosed?: boolean
}

/** The practice bench: a panel of buttons, switches and lights to wire up. */
export const BENCH_TAGS: BenchTag[] = [
  { name: 'Start_PB', type: 'BOOL', io: 'input', momentary: true, description: 'Start push button (normally open)' },
  {
    name: 'Stop_PB',
    type: 'BOOL',
    io: 'input',
    momentary: true,
    normallyClosed: true,
    description: 'Stop push button (normally closed: ON until pressed)',
  },
  { name: 'Selector_Sw', type: 'BOOL', io: 'input', description: 'Two-position selector switch' },
  { name: 'Green_Light', type: 'BOOL', io: 'output', description: 'Green pilot light' },
  { name: 'Red_Light', type: 'BOOL', io: 'output', description: 'Red pilot light' },
  { name: 'Motor', type: 'BOOL', io: 'output', description: 'Motor starter coil' },
  { name: 'Memory_Bit', type: 'BOOL', io: 'internal', description: 'Internal bit for your own use' },
]

/** Starting program: a motor start/stop seal-in, ready to run. */
export const BENCH_PROGRAM: Program = {
  rungs: [rung(branch([XIC('Start_PB')], [XIC('Motor')]), XIC('Stop_PB'), OTE('Motor'))],
}

/** Input image from the state of the bench's controls. */
export function benchInputs(held: ReadonlySet<string>, switches: TagValues): TagValues {
  const inputs: TagValues = {}
  for (const tag of BENCH_TAGS) {
    if (tag.io !== 'input') continue
    if (tag.momentary) {
      const pressed = held.has(tag.name)
      inputs[tag.name] = tag.normallyClosed ? !pressed : pressed
    } else {
      inputs[tag.name] = switches[tag.name] ?? false
    }
  }
  return inputs
}
