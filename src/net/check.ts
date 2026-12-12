import type { CheckResult } from '../game/checker'
import { analyze, resolveAddress } from './analyze'
import type { NetAnalysis, NetCheck, NetDevice, NetProject } from './types'

/** Runs a network level's checks against the player's configuration. */
export function checkNet(project: NetProject, checks: NetCheck[]): CheckResult {
  const a = analyze(project)
  const results = checks.map((c) => {
    const why = c.test(project, a)
    return why ? { name: c.name, passed: false, message: why } : { name: c.name, passed: true }
  })
  return { passed: results.every((r) => r.passed), problems: [], results }
}

/* Building blocks for level checks ----------------------------------------- */

const deviceNamed = (p: NetProject, name: string): NetDevice | undefined => p.devices.find((d) => d.name === name)

/** The named device's lights are green: it's addressed, reachable and connected. */
export const deviceOk =
  (name: string): NetCheck['test'] =>
  (p, a) => {
    const d = deviceNamed(p, name)
    if (!d) return `${name} is missing.`
    const s = a.devices[d.id]
    return s.ok ? null : `${name}: ${s.notes[0]}`
  }

/** An I/O entry for the device at `ip` exists and its connection runs. */
export const connectedAt =
  (ip: string, what: string): NetCheck['test'] =>
  (p, a) => {
    const entries = p.io.filter((e) => e.ip.trim() === ip)
    if (entries.length === 0) {
      const wrong = p.io.find((e) => e.kind === 'adapter' && !a.io[e.id].ok)
      return wrong ? `${what}: ${a.io[wrong.id].problem}` : `${what} isn’t in the I/O configuration yet. Add it with the address ${ip}.`
    }
    const bad = entries.find((e) => !a.io[e.id].ok)
    return bad ? `${what}: ${a.io[bad.id].problem}` : null
  }

/** An alias points at the terminal where `wired` is connected. */
export const aliasTo =
  (alias: string, wired: string): NetCheck['test'] =>
  (p: NetProject, a: NetAnalysis) => {
    const al = p.aliases.find((x) => x.name === alias)
    if (!al?.address) return `${alias} doesn’t point anywhere yet. Pick the address where the ${wired.toLowerCase()} is wired.`
    const r = resolveAddress(p, a, al.address)
    if (!r) return `${alias} points at ${al.address}, which isn’t a real point in your I/O configuration.`
    if (r.wired !== wired)
      return `${alias} points at slot ${r.slot}, point ${r.point}, but that’s ${r.wired ? `the ${r.wired.toLowerCase()}` : 'an unused terminal'}. Check the wiring list for the ${wired.toLowerCase()}.`
    return null
  }
