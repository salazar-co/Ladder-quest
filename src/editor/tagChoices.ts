import { STATUS_BITS, type Op } from '../engine'
import type { IoTag } from '../game/io'

/** Tags that make sense for an instruction, as picker options. */
export function tagChoices(op: Op, tags: IoTag[]): string[] {
  switch (op) {
    case 'XIC':
    case 'XIO':
      return tags.flatMap((t) => (t.type === 'BOOL' ? [t.name] : STATUS_BITS[t.type].map((b) => `${t.name}.${b}`)))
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
  }
}

