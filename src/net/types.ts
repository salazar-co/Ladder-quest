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
  /** Sent out on the network on a schedule for other controllers to consume. */
  produced?: boolean
}

export type MsgTrigger = 'once' | 'scan' | 'timer'

export const TRIGGERS: Record<MsgTrigger, { label: string; help: string }> = {
  once: { label: 'Rung always true', help: 'The message fires when the rung goes true, then never again, because the rung never goes false.' },
  scan: { label: 'Re-fire as soon as it’s done', help: 'The rung uses the message’s own .DN bit to fire it again straight away, every few scans.' },
  timer: { label: 'A 1 second timer re-fires it', help: 'A timer’s .DN bit fires the message once a second, and the timer restarts.' },
}

/** A message (MSG) instruction's setup: asks another controller for data, or sends it data. */
export interface MsgConfig {
  type: 'read' | 'write' | ''
  /** Tag in the other controller. */
  remoteTag: string
  /** Tag in this controller. */
  localTag: string
  /** Path: the other controller's IP address, then its slot in its rack. */
  targetIp: string
  slot: string
  trigger: MsgTrigger | ''
}

/** A consumed tag: receives another controller's produced tag every RPI. */
export interface Consumed {
  id: string
  name: string
  type: CtrlTag['type']
  /** Name of the producing controller in the I/O configuration. */
  producer: string
  remoteTag: string
  rpi: number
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
  /** Controllers: the slot it sits in, in its own rack (default 0). */
  slot?: number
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

export type Baud = 125 | 250 | 500

/** A node on a CAN-based device network. */
export interface CanNode {
  id: string
  name: string
  kind: 'scanner' | 'node'
  /** What it is, in plain words. */
  what: string
  /** Node address (MAC ID), 0 to 63, as typed. */
  address: string
  /** Bit rate in kbit/s. */
  baud: Baud
  /** In the scanner's scan list, so the scanner exchanges I/O with it. */
  scanned: boolean
  locked?: boolean
}

export interface CanBus {
  nodes: CanNode[]
  /** 121 ohm terminating resistors at each end of the trunk. */
  termStart: boolean
  termEnd: boolean
}

/** A message that a node puts on a raw CAN bus. */
export interface CanFrame {
  id: string
  name: string
  sender: string
  /** 11-bit identifier, typed in hex. Lower wins arbitration. */
  canId: string
  /** Data bytes in hex, for show. */
  data: string
}

export interface NetProject {
  devices: NetDevice[]
  io: IoEntry[]
  aliases: Alias[]
  msg?: MsgConfig
  consumed?: Consumed[]
  can?: CanBus
  frames?: CanFrame[]
  /** Answers to the level's questions, by question id. */
  answers?: Record<string, string>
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
  msg?: IoStatus
  consumed: Record<string, IoStatus>
  can?: CanAnalysis
}

export interface CanAnalysis {
  /** A problem with the trunk itself that hits every node. */
  bus: string | null
  nodes: Record<string, DeviceStatus>
}

export interface Question {
  id: string
  question: string
  placeholder?: string
}

/** Panels a level shows under the network. */
export type NetPanel = 'io' | 'aliases' | 'msg' | 'produce' | 'can' | 'frames'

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
  /** Questions the player answers in words or numbers. */
  questions?: Question[]
  start: NetProject
  checks: NetCheck[]
  /** A configuration that passes, used to test the level. */
  solution: NetProject
}
