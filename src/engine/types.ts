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

export type TagType = 'BOOL' | 'TIMER' | 'COUNTER'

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
export const STATUS_BITS: Record<'TIMER' | 'COUNTER', string[]> = {
  TIMER: ['DN', 'TT', 'EN'],
  COUNTER: ['DN', 'CU'],
}

export const OUTPUT_OPS: ReadonlySet<Op> = new Set(['OTE', 'OTL', 'OTU', 'TON', 'TOF', 'CTU', 'RES'])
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
}

/** Read a tag as a bit: numbers count as ON when not zero. */
export const bit = (values: TagValues, name: string): boolean => Boolean(values[name])
