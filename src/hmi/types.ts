import type { Program, TagType, TagValues } from '../engine'
import type { Device, IoTag, Plant } from '../game/io'

/** The objects an operator screen can hold. */
export type HmiKind = 'button' | 'toggle' | 'indicator' | 'numeric' | 'entry' | 'bar' | 'trend' | 'alarm' | 'nav'

export type Security = 'operator' | 'maintenance'

export interface HmiObject {
  id: string
  kind: HmiKind
  /** The controller tag this object reads or writes. Navigation buttons have none. */
  tag: string
  label: string
  /** Entry limits, bar and trend range. */
  min?: number
  max?: number
  unit?: string
  /** Indicator colour when ON. */
  color?: 'green' | 'red' | 'amber'
  /** Alarm text shown when the alarm is active. */
  message?: string
  /** Navigation button: the screen it opens. */
  target?: string
  /** Who may use it. Missing means anyone (operator). */
  security?: Security
}

export interface HmiScreen {
  name: string
  objects: HmiObject[]
}

export interface HmiProject {
  screens: HmiScreen[]
}

export interface KindInfo {
  name: string
  help: string
  /** Tag types it can be tied to; empty for navigation. */
  types: TagType[]
  /** Writes to the controller (so it should be tied to an internal tag, not a real input or output). */
  writes: boolean
}

export const KINDS: Record<HmiKind, KindInfo> = {
  button: { name: 'Push button', help: 'Momentary: writes ON while pressed, OFF when let go.', types: ['BOOL'], writes: true },
  toggle: { name: 'Toggle switch', help: 'Maintained: each click flips the tag and it stays there.', types: ['BOOL'], writes: true },
  indicator: { name: 'Indicator', help: 'A light that shows whether a BOOL tag is ON.', types: ['BOOL'], writes: false },
  numeric: { name: 'Number display', help: 'Shows the value of a number tag, with units.', types: ['DINT', 'REAL'], writes: false },
  entry: { name: 'Number entry', help: 'Lets the operator type a value. Min and max stop bad entries.', types: ['DINT', 'REAL'], writes: true },
  bar: { name: 'Bar graph', help: 'Fills from min to max, like a level gauge.', types: ['DINT', 'REAL'], writes: false },
  trend: { name: 'Trend', help: 'Draws a number tag over time, so you can see what happened.', types: ['DINT', 'REAL'], writes: false },
  alarm: { name: 'Alarm banner', help: 'Shows its message while the alarm tag is ON.', types: ['BOOL'], writes: false },
  nav: { name: 'Go to screen', help: 'A button that opens another screen.', types: [], writes: false },
}

export const KIND_ORDER: HmiKind[] = ['button', 'toggle', 'indicator', 'numeric', 'entry', 'bar', 'trend', 'alarm', 'nav']

/** What a correct screen must contain. Checked against the player's design. */
export interface HmiRequirement {
  name: string
  kind: HmiKind | HmiKind[]
  tag?: string
  /** Screen it must be on. Missing means any screen. */
  screen?: string
  /** Navigation target. */
  target?: string
  min?: number
  max?: number
  security?: Security
  /** The object needs alarm text. */
  message?: boolean
  /** Shown when nothing matching is found. */
  fail: string
}

/** An HMI level: the controller program is written; the player builds the screens. */
export interface HmiPlay {
  brief: string[]
  tags: IoTag[]
  devices: Device[]
  /** The controller program, already written and read-only. */
  program: Program
  plant?: Plant
  initial?: TagValues
  start: HmiProject
  hints: string[]
  requirements: HmiRequirement[]
  /** A screen design that passes, used to test the level. */
  solution: HmiProject
}

export const kindsOf = (r: HmiRequirement): HmiKind[] => (Array.isArray(r.kind) ? r.kind : [r.kind])
