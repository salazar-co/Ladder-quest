/**
 * Program model for the ladder logic engine.
 *
 * A program is a list of rungs. Each rung is a left-to-right series of
 * elements. An element is either a single instruction or a branch, which
 * holds parallel paths that are each a series of elements themselves.
 */

/** Bit instructions supported so far. */
export type BitOp =
  | 'XIC' // Examine If Closed: "Is it on?"
  | 'XIO' // Examine If Open: "Is it off?"
  | 'OTE' // Output Energize: "Turn on"
  | 'OTL' // Output Latch: "Latch on"
  | 'OTU' // Output Unlatch: "Unlatch"

export interface Instruction {
  kind: 'instruction'
  op: BitOp
  /** Name of the BOOL tag this instruction reads or writes. */
  tag: string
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

export type TagType = 'BOOL'

export interface TagDefinition {
  name: string
  type: TagType
  /** Friendly description shown to the player, e.g. "Start push button". */
  description?: string
}

/** Current value of every tag, by name. */
export type TagValues = Record<string, boolean>

export const OUTPUT_OPS: ReadonlySet<BitOp> = new Set(['OTE', 'OTL', 'OTU'])

export const FRIENDLY_NAMES: Record<BitOp, string> = {
  XIC: 'Is it on?',
  XIO: 'Is it off?',
  OTE: 'Turn on',
  OTL: 'Latch on',
  OTU: 'Unlatch',
}
