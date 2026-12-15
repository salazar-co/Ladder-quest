import type { Op } from '../engine'
import type { IoTag } from '../game/io'

export type ToolGroup = 'Bit' | 'Timer/Counter' | 'Compare' | 'Compute/Math' | 'Move/Logical'

export interface Tool {
  op: Op
  help: string
  needs?: 'TIMER' | 'COUNTER' | 'EITHER' | 'NUMBER'
}

export const PALETTE: Tool[] = [
  { op: 'XIC', help: 'Passes power when its tag is ON.' },
  { op: 'XIO', help: 'Passes power when its tag is OFF.' },
  { op: 'OTE', help: 'Turns its tag ON while the rung has power, OFF when it doesn’t.' },
  { op: 'OTL', help: 'Turns its tag ON and leaves it on, even after the rung loses power.' },
  { op: 'OTU', help: 'Turns a latched tag OFF.' },
  { op: 'TON', help: 'On-delay timer: counts while the rung has power; .DN turns on at the preset.', needs: 'TIMER' },
  { op: 'TOF', help: 'Off-delay timer: .DN is on while the rung has power and for the preset after it loses power.', needs: 'TIMER' },
  { op: 'CTU', help: 'Counter: adds 1 each time the rung goes from off to on; .DN turns on at the preset.', needs: 'COUNTER' },
  { op: 'RES', help: 'Resets a timer or counter back to 0.', needs: 'EITHER' },
  { op: 'MOV', help: 'Copies Source into Dest while the rung is true.', needs: 'NUMBER' },
  { op: 'ADD', help: 'Dest = A + B while the rung is true.', needs: 'NUMBER' },
  { op: 'SUB', help: 'Dest = A − B while the rung is true.', needs: 'NUMBER' },
  { op: 'MUL', help: 'Dest = A × B while the rung is true.', needs: 'NUMBER' },
  { op: 'DIV', help: 'Dest = A ÷ B while the rung is true.', needs: 'NUMBER' },
  { op: 'EQU', help: 'Passes power when A equals B.', needs: 'NUMBER' },
  { op: 'NEQ', help: 'Passes power when A is not equal to B.', needs: 'NUMBER' },
  { op: 'GRT', help: 'Passes power when A is greater than B.', needs: 'NUMBER' },
  { op: 'GEQ', help: 'Passes power when A is greater than or equal to B.', needs: 'NUMBER' },
  { op: 'LES', help: 'Passes power when A is less than B.', needs: 'NUMBER' },
  { op: 'LEQ', help: 'Passes power when A is less than or equal to B.', needs: 'NUMBER' },
  { op: 'LIM', help: 'Passes power when Low ≤ Test ≤ High.', needs: 'NUMBER' },
  { op: 'SCP', help: 'Scales Input from the In range to the Out range, into Dest.', needs: 'NUMBER' },
]


/** Instruction groups, as on the instruction toolbar tabs of a Logix-style editor. */
export const TOOL_GROUPS: Record<ToolGroup, Op[]> = {
  Bit: ['XIC', 'XIO', 'OTE', 'OTL', 'OTU'],
  'Timer/Counter': ['TON', 'TOF', 'CTU', 'RES'],
  Compare: ['EQU', 'NEQ', 'GRT', 'GEQ', 'LES', 'LEQ', 'LIM'],
  'Compute/Math': ['ADD', 'SUB', 'MUL', 'DIV', 'SCP'],
  'Move/Logical': ['MOV'],
}

/** The tools this level's tags can use. */
export function availableTools(tags: IoTag[]): Tool[] {
  const has = (type: string) => tags.some((t) => t.type === type)
  return PALETTE.filter(({ needs }) => {
    if (!needs) return true
    if (needs === 'NUMBER') return has('DINT') || has('REAL')
    return needs === 'EITHER' ? has('TIMER') || has('COUNTER') : has(needs)
  })
}
