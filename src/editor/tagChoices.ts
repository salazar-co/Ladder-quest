import { NUMERIC_MEMBERS, NUMERIC_TYPES, STATUS_BITS, type Op } from '../engine'
import type { IoTag } from '../game/io'

/** Tags that make sense for an instruction, as picker options. */
export function tagChoices(op: Op, tags: IoTag[]): string[] {
  switch (op) {
    case 'XIC':
    case 'XIO':
      return tags.flatMap((t) => (t.type === 'BOOL' ? [t.name] : (STATUS_BITS[t.type] ?? []).map((b) => `${t.name}.${b}`)))
    case 'OTE':
    case 'OTL':
    case 'OTU':
      return tags.filter((t) => t.type === 'BOOL' && t.io !== 'input').map((t) => t.name)
    case 'TON':
    case 'TOF':
      return tags.filter((t) => t.type === 'TIMER').map((t) => t.name)
    case 'CTU':
      return tags.filter((t) => t.type === 'COUNTER').map((t) => t.name)
    case 'RES':
      return tags.filter((t) => t.type === 'TIMER' || t.type === 'COUNTER').map((t) => t.name)
    default:
      return []
  }
}

/** Tags a numeric operand can use: anything with a number, or only writable numbers for a destination. */
export function numericChoices(tags: IoTag[], dest: boolean): string[] {
  if (dest) return tags.filter((t) => NUMERIC_TYPES.has(t.type) && t.io !== 'input').map((t) => t.name)
  return tags.flatMap((t) =>
    NUMERIC_TYPES.has(t.type) ? [t.name] : (NUMERIC_MEMBERS[t.type] ?? []).map((m) => `${t.name}.${m}`),
  )
}

