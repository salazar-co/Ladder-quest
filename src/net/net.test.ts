import { describe, expect, it } from 'vitest'
import { LEVELS } from '../game/levels'
import { addressProblem, analyze, ioStatus, parseIp, resolveAddress, sameNetwork } from './analyze'
import { checkNet } from './check'
import type { NetProject } from './types'

describe('addresses', () => {
  it('parses valid IPs and rejects bad ones', () => {
    expect(parseIp('192.168.1.20')).toEqual([192, 168, 1, 20])
    expect(parseIp('192.168.1')).toBeNull()
    expect(parseIp('192.168.1.256')).toBeNull()
    expect(parseIp('192.168.one.2')).toBeNull()
  })

  it('explains reserved and invalid addresses', () => {
    expect(addressProblem('', '255.255.255.0')).toContain('no IP address')
    expect(addressProblem('192.168.1.0', '255.255.255.0')).toContain('whole network')
    expect(addressProblem('192.168.1.255', '255.255.255.0')).toContain('broadcast')
    expect(addressProblem('192.168.1.5', '255.0.255.0')).toContain('subnet mask')
    expect(addressProblem('192.168.1.5', '255.255.255.0')).toBeNull()
  })

  it('knows which devices share a network', () => {
    const m = '255.255.255.0'
    expect(sameNetwork({ ip: '192.168.1.10', mask: m }, { ip: '192.168.1.99', mask: m })).toBe(true)
    expect(sameNetwork({ ip: '192.168.1.10', mask: m }, { ip: '192.168.0.99', mask: m })).toBe(false)
  })
})

const net = (level: number) => LEVELS.find((l) => l.number === level)!.net!

describe('network levels', () => {
  for (const level of LEVELS.filter((l) => l.net)) {
    describe(`level ${level.number}: ${level.machine}`, () => {
      const play = level.net!
      it('passes with its own solution', () => {
        const r = checkNet(play.solution, play.checks)
        expect(r.results.filter((x) => !x.passed)).toEqual([])
      })
      it('fails with its starting setup', () => {
        expect(checkNet(play.start, play.checks).passed).toBe(false)
      })
      it('has a controller the player is programming', () => {
        expect(play.start.devices.filter((d) => d.mine)).toHaveLength(1)
      })
    })
  }
})

describe('addresses level explains each fault', () => {
  const play = net(21)
  const a = analyze(play.start)

  it('shows the duplicate as solid red on both devices', () => {
    expect(a.devices.drv.ns).toBe('red')
    expect(a.devices.plc.ns).toBe('red')
    expect(a.devices.drv.notes[0]).toContain('Duplicate IP')
  })

  it('shows the HMI on the wrong network as flashing green', () => {
    expect(a.devices.hmi.ns).toBe('flash-green')
    expect(a.devices.hmi.notes[0]).toContain('192.168.1.x')
  })

  it('a device at the wrong address shows a failed connection', () => {
    const p: NetProject = { ...play.solution, devices: play.solution.devices.map((d) => (d.id === 'io' ? { ...d, ip: '192.168.1.21' } : d)) }
    const r = checkNet(p, play.checks)
    expect(r.results.find((x) => !x.passed)?.message).toContain('Online, but no controller')
    expect(ioStatus(p, p.io[0]).problem).toContain('nothing answers at 192.168.1.20')
  })
})

describe('remote I/O level', () => {
  const play = net(22)
  const entry = play.solution.io.find((e) => e.kind === 'adapter')!

  it('a card in the wrong slot is a keying mismatch', () => {
    const p: NetProject = { ...play.solution, io: play.solution.io.map((e) => (e === entry ? { ...e, modules: ['out8', 'in8'] } : e)) }
    expect(analyze(p).io[entry.id].problem).toContain('keying mismatch')
  })

  it('pointing an alias at the wrong wire says what is really there', () => {
    const p: NetProject = { ...play.solution, aliases: play.solution.aliases.map((al) => (al.name === 'Box_Eye' ? { ...al, address: 'Conveyor_IO:1:I.Data.0' } : al)) }
    const r = checkNet(p, play.checks)
    expect(r.results.find((x) => !x.passed)?.message).toContain('the start button')
  })

  it('a slow RPI fails with the reason', () => {
    const p: NetProject = { ...play.solution, io: play.solution.io.map((e) => (e === entry ? { ...e, rpi: 50 } : e)) }
    expect(checkNet(p, play.checks).results.find((x) => !x.passed)?.message).toContain('miss a box')
  })

  it('resolves an alias to the wired device', () => {
    const r = resolveAddress(play.solution, analyze(play.solution), 'Conveyor_IO:2:O.Data.0')
    expect(r?.wired).toBe('Conveyor motor')
    expect(r?.live).toBe(true)
  })
})
