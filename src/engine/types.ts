/**
 * Program model for the ladder logic engine.
 *
 * A program is a list of rungs. Each rung is a left-to-right series of
 * elements. An element is either a single instruction or a branch, which
 * holds parallel paths that are each a series of elements themselves.
 */

/** Instructions supported so far. */
export type Op =
  | 'XIC' // Examine If Closed: "Is it on?"
  | 'XIO' // Examine If Open: "Is it off?"
  | 'OTE' // Output Energize: "Turn on"
  | 'OTL' // Output Latch: "Latch on"
  | 'OTU' // Output Unlatch: "Unlatch"
  | 'TON' // Timer On Delay
  | 'TOF' // Timer Off Delay
  | 'CTU' // Count Up
  | 'RES' // Reset a timer or counter
  | 'MOV' // Move (copy) a value
  | 'ADD'
  | 'SUB'
  | 'MUL'
  | 'DIV'
  | 'EQU' // Equal
  | 'NEQ' // Not equal
  | 'GRT' // Greater than
  | 'GEQ' // Greater than or equal
  | 'LES' // Less than
  | 'LEQ' // Less than or equal
  | 'LIM' // Limit test: low <= test <= high
  | 'SCP' // Scale with parameters

/** @deprecated Use Op. Kept so older imports keep working. */
export type BitOp = Op

export interface Instruction {
  kind: 'instruction'
  op: Op
  /**
   * The tag this instruction uses. For XIC/XIO this can be a BOOL tag or a
   * timer/counter status bit such as "Fan_Delay.DN".
   */
  tag: string
  /** TON/TOF: preset in milliseconds. CTU: count to reach. */
  preset?: number
  /**
   * Numeric instructions: one entry per operand, in the order given by
   * OPERANDS. Each is a tag name or a number written as text ("25").
   */
  operands?: string[]
}

export interface Branch {
  kind: 'branch'
  /** Parallel paths. Power leaves the branch if any path passes it. */
  paths: Element[][]
}

export type Element = Instruction | Branch

export interface Rung {
  elements: Element[]
  /** Optional note shown above the rung. */
  comment?: string
}

export interface Program {
  rungs: Rung[]
}

export type TagType = 'BOOL' | 'TIMER' | 'COUNTER' | 'DINT' | 'REAL'

export interface TagDefinition {
  name: string
  type: TagType
  /** Friendly description shown to the player, e.g. "Start push button". */
  description?: string
}

/**
 * Current value of every tag, by name. Timers and counters are stored as
 * flat members: "Fan_Delay.ACC" (number), "Fan_Delay.DN" (boolean) and so on.
 */
export type TagValues = Record<string, boolean | number>

/** Status bits a player can examine with XIC/XIO, by tag type. */
export const STATUS_BITS: Partial<Record<TagType, string[]>> = {
  TIMER: ['DN', 'TT', 'EN'],
  COUNTER: ['DN', 'CU'],
}

export interface OperandSpec {
  label: string
  /** A destination is written by the instruction and must be a numeric tag. */
  dest?: boolean
}

/** Operands for numeric instructions, in order. */
export const OPERANDS: Partial<Record<Op, OperandSpec[]>> = {
  MOV: [{ label: 'Source' }, { label: 'Dest', dest: true }],
  ADD: [{ label: 'A' }, { label: 'B' }, { label: 'Dest', dest: true }],
  SUB: [{ label: 'A' }, { label: 'B' }, { label: 'Dest', dest: true }],
  MUL: [{ label: 'A' }, { label: 'B' }, { label: 'Dest', dest: true }],
  DIV: [{ label: 'A' }, { label: 'B' }, { label: 'Dest', dest: true }],
  EQU: [{ label: 'A' }, { label: 'B' }],
  NEQ: [{ label: 'A' }, { label: 'B' }],
  GRT: [{ label: 'A' }, { label: 'B' }],
  GEQ: [{ label: 'A' }, { label: 'B' }],
  LES: [{ label: 'A' }, { label: 'B' }],
  LEQ: [{ label: 'A' }, { label: 'B' }],
  LIM: [{ label: 'Low' }, { label: 'Test' }, { label: 'High' }],
  SCP: [
    { label: 'Input' },
    { label: 'In min' },
    { label: 'In max' },
    { label: 'Out min' },
    { label: 'Out max' },
    { label: 'Dest', dest: true },
  ],
}

/** Numeric members of timers and counters that math and compares can read. */
export const NUMERIC_MEMBERS: Partial<Record<TagType, string[]>> = {
  TIMER: ['ACC', 'PRE'],
  COUNTER: ['ACC', 'PRE'],
}

export const COMPARE_OPS: ReadonlySet<Op> = new Set(['EQU', 'NEQ', 'GRT', 'GEQ', 'LES', 'LEQ', 'LIM'])
export const NUMERIC_TYPES: ReadonlySet<TagType> = new Set(['DINT', 'REAL'])

export const OUTPUT_OPS: ReadonlySet<Op> = new Set([
  'OTE',
  'OTL',
  'OTU',
  'TON',
  'TOF',
  'CTU',
  'RES',
  'MOV',
  'ADD',
  'SUB',
  'MUL',
  'DIV',
  'SCP',
])
export const PRESET_OPS: ReadonlySet<Op> = new Set(['TON', 'TOF', 'CTU'])

export const FRIENDLY_NAMES: Record<Op, string> = {
  XIC: 'Is it on?',
  XIO: 'Is it off?',
  OTE: 'Turn on',
  OTL: 'Latch on',
  OTU: 'Unlatch',
  TON: 'Wait, then on',
  TOF: 'Stay on, then off',
  CTU: 'Count up',
  RES: 'Reset',
  MOV: 'Copy value',
  ADD: 'Add',
  SUB: 'Subtract',
  MUL: 'Multiply',
  DIV: 'Divide',
  EQU: 'Is it equal?',
  NEQ: 'Is it different?',
  GRT: 'Is A bigger?',
  GEQ: 'Is A at least B?',
  LES: 'Is A smaller?',
  LEQ: 'Is A at most B?',
  LIM: 'Is it in range?',
  SCP: 'Scale',
}

/** True if an operand is a number literal rather than a tag name. */
export const isLiteral = (operand: string): boolean => operand.trim() !== '' && !Number.isNaN(Number(operand))

/** Read a tag as a bit: numbers count as ON when not zero. */
export const bit = (values: TagValues, name: string): boolean => Boolean(values[name])
