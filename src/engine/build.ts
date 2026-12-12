import type { BitOp, Branch, Element, Instruction, Rung } from './types'

/** Small helpers for writing programs by hand (levels, tests). */

const instr =
  (op: BitOp) =>
  (tag: string): Instruction => ({ kind: 'instruction', op, tag })

export const XIC = instr('XIC')
export const XIO = instr('XIO')
export const OTE = instr('OTE')
export const OTL = instr('OTL')
export const OTU = instr('OTU')

export const branch = (...paths: Element[][]): Branch => ({ kind: 'branch', paths })

export const rung = (...elements: Element[]): Rung => ({ elements })
