/** Kinds of thing that can sit on the plant's Ethernet network. */
export type NetKind = 'controller' | 'adapter' | 'hmi' | 'drive'

export const KIND_NAMES: Record<NetKind, string> = {
  controller: 'Controller',
  adapter: 'Remote I/O drop',
  hmi: 'HMI screen',
  drive: 'Drive (VFD)',
}

/** I/O cards that fit in a remote I/O drop. */
export type ModuleType = 'in8' | 'out8'

export const MODULE_NAMES: Record<ModuleType, string> = {
  in8: '8-point input card',
  out8: '8-point output card',
}

export interface CtrlTag {
  name: string
  type: 'BOOL' | 'DINT' | 'REAL'
  description?: string
}

/** A real device plugged into (or unplugged from) the network switch. */
export interface NetDevice {
  id: string
  kind: NetKind
  name: string
  ip: string
  mask: string
  plugged: boolean
  /** The controller the player is programming. */
  mine?: boolean
  /** The player can't change this device's address. */
  locked?: boolean
  /** Remote I/O: the cards really in the rack, slot 1 first. */
  modules?: ModuleType[]
  /** Remote I/O: what is wired to each point, by slot then point. */
  wiring?: Record<number, string[]>
  /** Controllers: tags other devices can read. */
  tags?: CtrlTag[]
}

/** One entry in the player's controller I/O configuration (the I/O tree). */
export interface IoEntry {
  id: string
  kind: 'adapter' | 'drive' | 'controller'
  name: string
  ip: string
  /** Remote I/O: cards the controller expects, slot 1 first. */
  modules: ModuleType[]
  /** Requested packet interval: how often data is exchanged, in ms. */
  rpi: number
  /** Set up by someone else in this level; the player can't edit it. */
  locked?: boolean
}

/** A friendly tag name pointing at a raw I/O address. */
export interface Alias {
  name: string
  description: string
  address: string
}

export interface NetProject {
  devices: NetDevice[]
  io: IoEntry[]
  aliases: Alias[]
}

export type Led = 'off' | 'green' | 'flash-green' | 'red' | 'flash-red'

export interface DeviceStatus {
  /** Cable plugged in and talking to the switch. */
  link: boolean
  /** Network status light. */
  ns: Led
  /** Plain-language notes, the first one is the most important. */
  notes: string[]
  ok: boolean
}

export interface IoStatus {
  ok: boolean
  problem?: string
}

export interface NetAnalysis {
  devices: Record<string, DeviceStatus>
  io: Record<string, IoStatus>
}

/** Panels a level shows under the network. */
export type NetPanel = 'io' | 'aliases'

export interface NetCheck {
  name: string
  /** Returns why it fails, or null when it passes. */
  test: (project: NetProject, analysis: NetAnalysis) => string | null
}

/** A network level: the player configures devices rather than writing logic. */
export interface NetPlay {
  brief: string[]
  hints: string[]
  panels: NetPanel[]
  /** The I/O configuration is only there to look at: no adding entries. */
  ioReadOnly?: boolean
  /** The player may plug and unplug cables. */
  cables?: boolean
  start: NetProject
  checks: NetCheck[]
  /** A configuration that passes, used to test the level. */
  solution: NetProject
}
