import type { Op } from '../engine'

/** Text symbols drawn for each instruction, like a printed ladder diagram. */
export const SYMBOLS: Record<Op, string> = {
  XIC: '┤ ├',
  XIO: '┤/├',
  OTE: '( )',
  OTL: '(L)',
  OTU: '(U)',
  TON: '[TON]',
  TOF: '[TOF]',
  CTU: '[CTU]',
  RES: '(RES)',
}
