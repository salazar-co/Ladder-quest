import { OTE, XIC, branch, rung, type Program } from '../engine'
import type { Device, IoTag } from '../game/io'

/** The practice bench: a panel of buttons, switches and lights to wire up. */
export const BENCH_TAGS: IoTag[] = [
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

export const BENCH_DEVICES: Device[] = [
  { tag: 'Start_PB', kind: 'pushbutton', label: 'Start' },
  { tag: 'Stop_PB', kind: 'stopbutton', label: 'Stop' },
  { tag: 'Selector_Sw', kind: 'switch', label: 'Selector' },
  { tag: 'Green_Light', kind: 'lamp', label: 'Green', color: 'green' },
  { tag: 'Red_Light', kind: 'lamp', label: 'Red', color: 'red' },
  { tag: 'Motor', kind: 'motor', label: 'Motor' },
]

/** Starting program: a motor start/stop seal-in, ready to run. */
export const BENCH_PROGRAM: Program = {
  rungs: [rung(branch([XIC('Start_PB')], [XIC('Motor')]), XIC('Stop_PB'), OTE('Motor'))],
}
