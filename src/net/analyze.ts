import { MODULE_NAMES, type Consumed, type CtrlTag, type DeviceStatus, type IoEntry, type IoStatus, type MsgConfig, type CanAnalysis, type CanBus, type CanFrame, type NetAnalysis, type NetDevice, type NetProject } from './types'

/** "192.168.1.20" → its four numbers, or null if it isn't a valid address. */
export function parseIp(text: string): number[] | null {
  const parts = text.trim().split('.')
  if (parts.length !== 4) return null
  const nums = parts.map((p) => (/^\d{1,3}$/.test(p) ? Number(p) : NaN))
  return nums.every((n) => n >= 0 && n <= 255) ? nums : null
}

const toInt = (ip: number[]) => ((ip[0] << 24) | (ip[1] << 16) | (ip[2] << 8) | ip[3]) >>> 0

/** A subnet mask is ones then zeros, like 255.255.255.0. */
function maskBits(text: string): number | null {
  const m = parseIp(text)
  if (!m) return null
  const n = toInt(m)
  const inverted = ~n >>> 0
  return (inverted & (inverted + 1)) === 0 && n !== 0 ? n : null
}

/** Why an address can't be used, in plain words, or null if it's fine. */
export function addressProblem(ip: string, mask: string): string | null {
  if (!ip.trim()) return 'It has no IP address yet.'
  const a = parseIp(ip)
  if (!a) return `“${ip}” isn’t a valid IP address. It needs four numbers from 0 to 255 with dots between, like 192.168.1.20.`
  const m = maskBits(mask)
  if (m === null) return `“${mask}” isn’t a valid subnet mask. On a small plant network it’s almost always 255.255.255.0.`
  const host = toInt(a) & ~m
  if (host === 0) return `${ip} ends in a zero device part. That address names the whole network, not one device.`
  if (host === (~m >>> 0)) return `${ip} is the broadcast address (it means “everyone”). Pick a number below it for the last part.`
  return null
}

/** The network part of an address, e.g. 192.168.1 for 192.168.1.20 with mask 255.255.255.0. */
export function networkOf(ip: string, mask: string): string {
  const a = parseIp(ip)
  const m = parseIp(mask)
  if (!a || !m) return '?'
  const keep = m.filter((x) => x === 255).length
  return a.slice(0, Math.max(1, keep)).join('.')
}

/** Can two devices with good addresses talk directly (no router)? */
export function sameNetwork(a: NetDevice | { ip: string; mask: string }, b: { ip: string; mask: string }): boolean {
  const ia = parseIp(a.ip)
  const ib = parseIp(b.ip)
  const ma = maskBits(a.mask)
  const mb = maskBits(b.mask)
  if (!ia || !ib || ma === null || mb === null) return false
  const x = toInt(ia)
  const y = toInt(ib)
  return ((x & ma) >>> 0) === ((y & ma) >>> 0) && ((x & mb) >>> 0) === ((y & mb) >>> 0)
}

export const myController = (p: NetProject): NetDevice | undefined => p.devices.find((d) => d.mine)

/** Plugged-in devices answering at an address. */
const answering = (p: NetProject, ip: string) => p.devices.filter((d) => d.plugged && d.ip.trim() === ip.trim() && !addressProblem(d.ip, d.mask))

const KIND_NOUN: Record<string, string> = {
  controller: 'a controller',
  adapter: 'a remote I/O drop',
  hmi: 'an HMI screen',
  drive: 'a drive (VFD)',
}
const card = (m: keyof typeof MODULE_NAMES) => `an ${MODULE_NAMES[m]}`

/** Status of one I/O configuration entry, as the controller sees it. */
export function ioStatus(p: NetProject, entry: IoEntry): IoStatus {
  const me = myController(p)
  const what = entry.name || 'This entry'
  if (!entry.name.trim()) return { ok: false, problem: 'It has no name yet. Give it one, like Conveyor_IO. Its tags are named after it.' }
  if (!/^[A-Za-z_]\w*$/.test(entry.name)) return { ok: false, problem: `“${entry.name}” isn’t a valid name. Use letters, numbers and _ only, starting with a letter.` }
  if (!parseIp(entry.ip)) return { ok: false, problem: `${what} needs the IP address of the real device.` }
  if (!(entry.rpi >= 2 && entry.rpi <= 750)) return { ok: false, problem: `${what}’s RPI must be between 2 and 750 ms.` }
  if (!me || addressProblem(me.ip, me.mask) || !me.plugged) return { ok: false, problem: 'The controller itself isn’t on the network.' }
  if (!sameNetwork(me, { ip: entry.ip, mask: me.mask }))
    return { ok: false, problem: `${entry.ip} is on a different network from the controller (${networkOf(me.ip, me.mask)}.x), so it can’t reach it.` }
  const found = answering(p, entry.ip).filter((d) => d !== me)
  if (found.length > 1) return { ok: false, problem: `Two devices answer at ${entry.ip} (${found.map((d) => d.name).join(' and ')}). A duplicate address breaks the connection.` }
  const dev = found[0]
  if (!dev) return { ok: false, problem: `Connection timed out: nothing answers at ${entry.ip}.` }
  if (!sameNetwork(dev, me)) return { ok: false, problem: `${dev.name} is at ${entry.ip} but its own settings put it on another network, so it can’t reply. Check its subnet mask.` }
  if (dev.kind !== entry.kind)
    return {
      ok: false,
      problem: `The device at ${entry.ip} is ${KIND_NOUN[dev.kind]}, not ${KIND_NOUN[entry.kind]}. The controller refuses to connect to the wrong kind of device (a keying mismatch).`,
    }
  if (entry.kind === 'adapter') {
    const real = dev.modules ?? []
    for (let i = 0; i < entry.modules.length; i++) {
      const want = entry.modules[i]
      const have = real[i]
      if (!have) return { ok: false, problem: `Slot ${i + 1} is empty in the real rack, but ${what} expects ${card(want)} there.` }
      if (have !== want)
        return {
          ok: false,
          problem: `Slot ${i + 1} holds ${card(have)}, but ${what} says it’s ${card(want)}. The card refuses the connection (a keying mismatch).`,
        }
    }
  }
  return { ok: true }
}

/** Works out what every light on the network shows, and why. */
export function analyze(p: NetProject): NetAnalysis {
  const me = myController(p)
  const io: Record<string, IoStatus> = {}
  for (const e of p.io) io[e.id] = ioStatus(p, e)

  const devices: Record<string, DeviceStatus> = {}
  for (const d of p.devices) {
    const status = (ns: DeviceStatus['ns'], ok: boolean, ...notes: string[]): DeviceStatus => ({ link: d.plugged, ns, ok, notes })
    if (!d.plugged) {
      devices[d.id] = status('off', false, 'The cable is unplugged: no link light on the port. Plug it into the switch.')
      continue
    }
    const bad = addressProblem(d.ip, d.mask)
    if (bad) {
      devices[d.id] = status('off', false, bad)
      continue
    }
    const twins = answering(p, d.ip).filter((x) => x !== d)
    if (twins.length > 0) {
      devices[d.id] = status('red', false, `Duplicate IP: ${twins.map((t) => t.name).join(' and ')} also uses ${d.ip}. Every device needs its own address.`)
      continue
    }
    if (d === me) {
      const failed = p.io.filter((e) => !io[e.id].ok)
      devices[d.id] =
        failed.length > 0
          ? status('green', true, `Online. ${failed.length} of its I/O connections ${failed.length === 1 ? 'has' : 'have'} a fault (see the I/O configuration).`)
          : status('green', true, 'Online, and every I/O connection is running.')
      continue
    }
    if (!me || !sameNetwork(d, me) || addressProblem(me.ip, me.mask)) {
      devices[d.id] = status(
        'flash-green',
        false,
        me
          ? `Can’t reach ${me.name}. It’s on network ${networkOf(me.ip, me.mask)}.x but this device is on ${networkOf(d.ip, d.mask)}.x. With mask 255.255.255.0 the first three numbers must match.`
          : 'There’s no controller to talk to.',
      )
      continue
    }
    if (d.kind === 'adapter' || d.kind === 'drive') {
      const entries = p.io.filter((e) => e.ip.trim() === d.ip.trim())
      const good = entries.find((e) => io[e.id].ok)
      if (good) devices[d.id] = status('green', true, `Connected: ${me.name} exchanges data with it every ${good.rpi} ms.`)
      else if (entries.length > 0) devices[d.id] = status('flash-red', false, `${me.name} tried to connect but failed: ${io[entries[0].id].problem}`)
      else devices[d.id] = status('flash-green', false, `Online, but no controller is connected to it. Add it to ${me.name}’s I/O configuration.`)
      continue
    }
    devices[d.id] = status('green', true, `Connected to ${me.name}.`)
  }
  const consumed: Record<string, IoStatus> = {}
  for (const c of p.consumed ?? []) consumed[c.id] = consumedStatus(p, c, io)
  return { devices, io, msg: p.msg ? msgStatus(p, p.msg) : undefined, consumed, can: p.can ? analyzeCan(p.can) : undefined }
}

/** Tag names aren't case-sensitive in a controller. */
export const findTag = (d: NetDevice | undefined, name: string): CtrlTag | undefined =>
  d?.tags?.find((t) => t.name.toLowerCase() === name.trim().toLowerCase())

const tagList = (d: NetDevice) => (d.tags ?? []).map((t) => t.name).join(', ')

/** Would a message with this setup get through, and if not, why? */
export function msgStatus(p: NetProject, m: MsgConfig): IoStatus {
  const me = myController(p)
  const fail = (problem: string): IoStatus => ({ ok: false, problem })
  if (!m.type) return fail('Pick a message type: Read gets data from the other controller, Write sends data to it.')
  if (!parseIp(m.targetIp)) return fail('The path needs the other controller’s IP address.')
  if (!me || !me.plugged || addressProblem(me.ip, me.mask)) return fail('This controller isn’t on the network.')
  const found = answering(p, m.targetIp).filter((d) => d !== me)
  if (found.length > 1) return fail(`Two devices answer at ${m.targetIp}. Fix the duplicate address first.`)
  const target = found[0]
  if (!target || !sameNetwork(target, me)) return fail(`Connection timed out: nothing answers at ${m.targetIp}.`)
  if (target.kind !== 'controller') return fail(`The device at ${m.targetIp} is ${KIND_NOUN[target.kind]}. Only a controller has tags to read or write.`)
  if (!/^\d+$/.test(m.slot.trim())) return fail('The path needs the slot the other controller sits in. That’s the last number of the path.')
  const slot = target.slot ?? 0
  if (Number(m.slot) !== slot) return fail(`Path error: there’s no controller in slot ${m.slot} of that rack. ${target.name} sits in slot ${slot}.`)
  if (!m.remoteTag.trim()) return fail(`Which tag in ${target.name}? Fill in the remote tag.`)
  const remote = findTag(target, m.remoteTag)
  if (!remote) return fail(`${target.name} has no tag called “${m.remoteTag}”. Its tags are: ${tagList(target)}.`)
  const local = findTag(me, m.localTag)
  if (!local) return fail(`This controller has no tag called “${m.localTag}”. Its tags are: ${tagList(me)}.`)
  if (remote.type !== local.type) return fail(`Type mismatch: ${remote.name} is a ${remote.type} but ${local.name} is a ${local.type}. Both ends must be the same type.`)
  if (!m.trigger) return fail('Choose what fires the message.')
  return { ok: true }
}

/** Does a consumed tag get its data from the producer? */
export function consumedStatus(p: NetProject, c: Consumed, io: Record<string, IoStatus>): IoStatus {
  const fail = (problem: string): IoStatus => ({ ok: false, problem })
  if (!/^[A-Za-z_]\w*$/.test(c.name)) return fail('Give the consumed tag a valid name (letters, numbers and _).')
  const entry = p.io.find((e) => e.kind === 'controller' && e.name === c.producer)
  if (!entry) return fail('Pick the producing controller. It must be in the I/O configuration first.')
  if (!io[entry.id]?.ok) return fail(`The connection to ${entry.name} isn’t working: ${io[entry.id]?.problem}`)
  const producer = answering(p, entry.ip)[0]
  const remote = findTag(producer, c.remoteTag)
  if (!c.remoteTag.trim()) return fail(`Which tag does ${entry.name} produce? Fill in the remote tag.`)
  if (!remote) return fail(`${producer.name} has no tag called “${c.remoteTag}”. Its tags are: ${tagList(producer)}.`)
  if (!remote.produced) return fail(`${remote.name} isn’t set as a produced tag in ${producer.name}, so nothing is sent. Tick Produced on it.`)
  if (remote.type !== c.type) return fail(`Size mismatch: ${remote.name} is a ${remote.type} but your consumed tag is a ${c.type}. The connection is refused.`)
  if (!(c.rpi >= 2 && c.rpi <= 750)) return fail('The RPI must be between 2 and 750 ms.')
  return { ok: true }
}

/** Address of one I/O point, e.g. Conveyor_IO:1:I.Data.3 */
export const pointAddress = (entry: string, slot: number, dir: 'I' | 'O', point: number) => `${entry}:${slot}:${dir}.Data.${point}`

/** Every raw I/O address the player's configuration creates. */
export function ioAddresses(p: NetProject): string[] {
  return p.io.flatMap((e) =>
    e.kind !== 'adapter'
      ? []
      : e.modules.flatMap((m, i) => Array.from({ length: 8 }, (_, pt) => pointAddress(e.name, i + 1, m === 'in8' ? 'I' : 'O', pt))),
  )
}

export interface ResolvedPoint {
  device: NetDevice
  slot: number
  dir: 'I' | 'O'
  point: number
  /** What is wired there, from the device's wiring list. */
  wired?: string
  /** The I/O connection is running, so the value is live. */
  live: boolean
}

/** Follow an alias address back to a real terminal on a real device. */
export function resolveAddress(p: NetProject, a: NetAnalysis, address: string): ResolvedPoint | null {
  const m = /^(\w+):(\d+):([IO])\.Data\.(\d+)$/.exec(address.trim())
  if (!m) return null
  const [, name, slotText, dir, pointText] = m
  const entry = p.io.find((e) => e.name === name && e.kind === 'adapter')
  if (!entry) return null
  const slot = Number(slotText)
  const point = Number(pointText)
  const mod = entry.modules[slot - 1]
  if (!mod || (mod === 'in8') !== (dir === 'I') || point > 7) return null
  const device = answering(p, entry.ip).find((d) => d.kind === 'adapter')
  if (!device) return null
  return { device, slot, dir: dir as 'I' | 'O', point, wired: device.wiring?.[slot]?.[point], live: a.io[entry.id]?.ok ?? false }
}

/* CAN ---------------------------------------------------------------------- */

/** Works out every CAN node's status lights. */
export function analyzeCan(bus: CanBus): CanAnalysis {
  const ends = Number(bus.termStart) + Number(bus.termEnd)
  const busProblem =
    ends === 2
      ? null
      : ends === 0
        ? 'Neither end of the trunk has a terminating resistor. Signals bounce back off the open ends and garble every frame.'
        : `The ${bus.termStart ? 'right' : 'left'}-hand end of the trunk has no terminating resistor. Signals bounce back off the open end and garble frames.`
  const scanner = bus.nodes.find((n) => n.kind === 'scanner')
  const rate = scanner?.baud ?? 125
  const taken = new Map<number, string>()
  const nodes: CanAnalysis['nodes'] = {}
  for (const n of bus.nodes) {
    const status = (ns: DeviceStatus['ns'], ok: boolean, note: string): DeviceStatus => ({ link: true, ns, ok, notes: [note] })
    const addr = /^\d{1,2}$/.test(n.address.trim()) ? Number(n.address) : NaN
    if (!(addr >= 0 && addr <= 63)) {
      nodes[n.id] = status('off', false, `“${n.address}” isn’t a node address. Addresses go from 0 to 63.`)
      continue
    }
    if (n.baud !== rate) {
      nodes[n.id] = status('red', false, `Bus off: this node talks at ${n.baud} kbit/s but the bus runs at ${rate} kbit/s. It can’t understand anything, piles up errors and shuts itself off.`)
      continue
    }
    const first = taken.get(addr)
    if (first) {
      nodes[n.id] = status('red', false, `Duplicate address: ${first} already uses address ${addr}, so this node refuses to go online.`)
      continue
    }
    taken.set(addr, n.name)
    if (busProblem) {
      nodes[n.id] = status('flash-red', false, `Communication errors. ${busProblem}`)
      continue
    }
    if (n.kind === 'node' && !n.scanned) {
      nodes[n.id] = status('flash-green', false, 'Online, but the scanner isn’t exchanging data with it. Add it to the scan list.')
      continue
    }
    nodes[n.id] = status('green', true, n.kind === 'scanner' ? 'Online and scanning.' : 'Exchanging I/O with the scanner.')
  }
  return { bus: busProblem, nodes }
}

/** An 11-bit CAN identifier typed in hex ("0x1A0" or "1A0"), or null. */
export function parseCanId(text: string): number | null {
  const t = text.trim().replace(/^0x/i, '')
  if (!/^[0-9a-f]{1,3}$/i.test(t)) return null
  const n = parseInt(t, 16)
  return n <= 0x7ff ? n : null
}

export const canIdText = (n: number) => `0x${n.toString(16).toUpperCase().padStart(3, '0')}`
export const canIdBits = (n: number) => n.toString(2).padStart(11, '0')

/** Problems with the frame IDs, by frame id. */
export function frameProblems(frames: CanFrame[]): Record<string, string> {
  const out: Record<string, string> = {}
  const seen = new Map<number, string>()
  for (const f of frames) {
    const n = parseCanId(f.canId)
    if (n === null) out[f.id] = `“${f.canId}” isn’t a valid ID. Use hex from 0x000 to 0x7FF (11 bits).`
    else if (seen.has(n)) out[f.id] = `Same ID as ${seen.get(n)}. Two nodes sending the same ID at once collide, so every ID must be unique.`
    else seen.set(n, f.name)
  }
  return out
}

/** The order frames get onto the bus when everyone starts talking at once: lowest ID first. */
export function busOrder(frames: CanFrame[]): CanFrame[] {
  return frames
    .filter((f) => parseCanId(f.canId) !== null)
    .sort((a, b) => parseCanId(a.canId)! - parseCanId(b.canId)!)
}
