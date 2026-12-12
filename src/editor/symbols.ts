import type { BitOp } from '../engine'

/** Text symbols drawn for each instruction, like a printed ladder diagram. */
export const SYMBOLS: Record<BitOp, string> = {
  XIC: '┤ ├',
  XIO: '┤/├',
  OTE: '( )',
  OTL: '(L)',
  OTU: '(U)',
}
