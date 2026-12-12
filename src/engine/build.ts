import type { Branch, Element, Instruction, Op, Rung } from './types'

/** Small helpers for writing programs by hand (levels, tests). */

const instr =
  (op: Op) =>
  (tag: string): Instruction => ({ kind: 'instruction', op, tag })

export const XIC = instr('XIC')
export const XIO = instr('XIO')
export const OTE = instr('OTE')
export const OTL = instr('OTL')
export const OTU = instr('OTU')
export const RES = instr('RES')

/** Timer on delay; preset in milliseconds. */
export const TON = (tag: string, preset: number): Instruction => ({ kind: 'instruction', op: 'TON', tag, preset })
/** Timer off delay; preset in milliseconds. */
export const TOF = (tag: string, preset: number): Instruction => ({ kind: 'instruction', op: 'TOF', tag, preset })
/** Count up to the preset. */
export const CTU = (tag: string, preset: number): Instruction => ({ kind: 'instruction', op: 'CTU', tag, preset })

export const branch = (...paths: Element[][]): Branch => ({ kind: 'branch', paths })

export const rung = (...elements: Element[]): Rung => ({ elements })
