import { NUMERIC_TYPES, type Element } from '../engine'
import type { IoTag } from '../game/io'

/**
 * Simulated I/O modules in a local chassis, Logix style. Each level's input
 * and output tags become aliases for points on these modules, so a tag like
 * Start_PB is also Local:1:I.Data.0.
 *
 * Slot 0 is the controller. Digital inputs go in slot 1, digital outputs in
 * slot 2, analog inputs in slot 3 and analog outputs in slot 4. Modules are
 * only added when the level has points for them, but slots keep their
 * numbers so addresses stay the same from level to level.
 */

export type ModuleKind = 'DI' | 'DO' | 'AI' | 'AO'

export interface IoPoint {
  /** Full address, e.g. "Local:1:I.Data.0" or "Local:3:I.Ch0Data". */
  address: string
  /** Point label inside the module: "Data.0", "Ch0Data". */
  member: string
  /** The alias tag that uses this point. */
  tag: IoTag
}

export interface IoModule {
  slot: number
  kind: ModuleKind
  name: string
  /** Module-defined tag for its data, e.g. "Local:1:I". */
  base: string
  points: IoPoint[]
}

const MODULE_INFO: Record<ModuleKind, { slot: number; name: string; dir: 'I' | 'O'; size: number }> = {
  DI: { slot: 1, name: '16 Point 24V DC Input', dir: 'I', size: 16 },
  DO: { slot: 2, name: '16 Point 24V DC Output', dir: 'O', size: 16 },
  AI: { slot: 3, name: '8 Channel Analog Input', dir: 'I', size: 8 },
  AO: { slot: 4, name: '4 Channel Analog Output', dir: 'O', size: 4 },
}

/** Tags that are already addressed to a device (network levels use "Drive:I.Status" and the like). */
const isAddressed = (t: IoTag) => t.name.includes(':')

function kindOf(t: IoTag): ModuleKind | null {
  if (t.io === 'internal' || isAddressed(t)) return null
  const analog = NUMERIC_TYPES.has(t.type)
  if (t.type !== 'BOOL' && !analog) return null
  if (t.io === 'input') return analog ? 'AI' : 'DI'
  return analog ? 'AO' : 'DO'
}

/** The modules a set of tags needs, with each tag on its own point. Extra modules are added past 16 points. */
export function ioModules(tags: IoTag[]): IoModule[] {
  const modules: IoModule[] = []
  const byKind = new Map<ModuleKind, IoModule[]>()
  let nextSlot = 5
  for (const tag of tags) {
    const kind = kindOf(tag)
    if (!kind) continue
    const info = MODULE_INFO[kind]
    const list = byKind.get(kind) ?? []
    let mod = list.at(-1)
    if (!mod || mod.points.length >= info.size) {
      const slot = list.length === 0 ? info.slot : nextSlot++
      mod = { slot, kind, name: info.name, base: `Local:${slot}:${info.dir}`, points: [] }
      list.push(mod)
      byKind.set(kind, list)
      modules.push(mod)
    }
    const n = mod.points.length
    const member = kind === 'DI' || kind === 'DO' ? `Data.${n}` : `Ch${n}Data`
    mod.points.push({ address: `${mod.base}.${member}`, member, tag })
  }
  return modules.sort((a, b) => a.slot - b.slot)
}

/** Alias address of each I/O tag, by tag name. */
export function aliasMap(tags: IoTag[]): Map<string, string> {
  return new Map(ioModules(tags).flatMap((m) => m.points.map((p) => [p.tag.name, p.address] as const)))
}

/**
 * Swap module addresses typed into a rung for the alias tags that use them,
 * so `XIC(Local:1:I.Data.0)` becomes `XIC(Start_PB)`. Status bits after an
 * address are not a thing for BOOL points, so only whole operands are swapped.
 */
export function resolveAddresses(elements: Element[], tags: IoTag[]): Element[] {
  const byAddress = new Map([...aliasMap(tags)].map(([name, addr]) => [addr.toLowerCase(), name]))
  const swap = (s: string) => byAddress.get(s.trim().toLowerCase()) ?? s
  const walk = (els: Element[]): Element[] =>
    els.map((el) =>
      el.kind === 'branch'
        ? { ...el, paths: el.paths.map(walk) }
        : { ...el, tag: swap(el.tag), ...(el.operands ? { operands: el.operands.map(swap) } : {}) },
    )
  return walk(elements)
}
