import { describe, expect, it } from 'vitest'
import { LEVELS } from '../game/levels'
import { addressProblem, analyze, analyzeCan, busOrder, ioStatus, parseCanId, parseIp, resolveAddress, sameNetwork } from './analyze'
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
      it('has one controller the player is programming, if it has an Ethernet network', () => {
        if (play.start.devices.length > 0) expect(play.start.devices.filter((d) => d.mine)).toHaveLength(1)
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

describe('message level', () => {
  const play = net(25)
  const withMsg = (patch: object): NetProject => ({ ...play.solution, msg: { ...play.solution.msg!, ...patch } })

  it('a wrong slot is a path error', () => {
    expect(analyze(withMsg({ slot: '2' })).msg?.problem).toContain('Path error')
  })
  it('a missing tag lists the real ones', () => {
    expect(analyze(withMsg({ remoteTag: 'PalletCount' })).msg?.problem).toContain('Pallet_Count')
  })
  it('tag names are not case-sensitive', () => {
    expect(analyze(withMsg({ remoteTag: 'pallet_count' })).msg?.ok).toBe(true)
  })
  it('pointing at the HMI explains why', () => {
    expect(analyze(withMsg({ targetIp: '192.168.1.40' })).msg?.problem).toContain('HMI')
  })
  it('a type mismatch is refused', () => {
    expect(analyze(withMsg({ localTag: 'Filler_Speed' })).msg?.problem).toContain('Type mismatch')
  })
  it('fire-once and fire-every-scan both fail with a reason', () => {
    expect(checkNet(withMsg({ trigger: 'once' }), play.checks).results.find((r) => !r.passed)?.message).toContain('freezes')
    expect(checkNet(withMsg({ trigger: 'scan' }), play.checks).results.find((r) => !r.passed)?.message).toContain('hogs')
  })
})

describe('produced/consumed level', () => {
  const play = net(26)
  it('a type mismatch is a size mismatch', () => {
    const p: NetProject = { ...play.solution, consumed: play.solution.consumed!.map((c) => ({ ...c, type: 'DINT' as const })) }
    expect(Object.values(analyze(p).consumed)[0].problem).toContain('Size mismatch')
  })
  it('forgetting to produce the tag says so', () => {
    const p: NetProject = { ...play.solution, devices: play.solution.devices.map((d) => (d.id === 'fill' ? { ...d, tags: d.tags!.map((t) => ({ ...t, produced: false })) } : d)) }
    expect(Object.values(analyze(p).consumed)[0].problem).toContain('isn’t set as a produced tag')
  })
})

describe('diagnose level', () => {
  const a = analyze(net(27).start)
  it('shows each fault on the right light', () => {
    expect(a.devices.hmi).toMatchObject({ link: false, ns: 'off' })
    expect(a.devices.drv.ns).toBe('red')
    expect(a.devices.io.ns).toBe('red')
  })
  it('after fixing the address the I/O drop flashes red for the wrong card', () => {
    const start = net(27).start
    const p: NetProject = { ...start, devices: start.devices.map((d) => (d.id === 'drv' ? { ...d, ip: '192.168.1.30' } : d)) }
    const s = analyze(p).devices.io
    expect(s.ns).toBe('flash-red')
    expect(s.notes[0]).toContain('keying mismatch')
  })
})

describe('CAN bus', () => {
  const play = net(28)
  const a = analyzeCan(play.start.can!)

  it('reports a missing terminator for the whole bus', () => {
    expect(a.bus).toContain('Neither end')
    expect(analyzeCan({ ...play.start.can!, termStart: true }).bus).toContain('right-hand end')
  })
  it('shows the duplicate address and the wrong bit rate as solid red', () => {
    expect(a.nodes.pe1.ns).toBe('flash-red')
    expect(a.nodes.pe2).toMatchObject({ ns: 'red' })
    expect(a.nodes.pe2.notes[0]).toContain('Duplicate address')
    expect(a.nodes.vlv.notes[0]).toContain('Bus off')
  })
  it('a node left out of the scan list flashes green', () => {
    const fixed = play.solution.can!
    const s = analyzeCan({ ...fixed, nodes: fixed.nodes.map((n) => (n.id === 'mtr' ? { ...n, scanned: false } : n)) })
    expect(s.nodes.mtr.ns).toBe('flash-green')
  })

  it('parses hex IDs and orders frames lowest first', () => {
    expect(parseCanId('0x7FF')).toBe(0x7ff)
    expect(parseCanId('800')).toBeNull()
    expect(parseCanId('0x1G0')).toBeNull()
    expect(busOrder(net(29).solution.frames!).map((f) => f.id)).toEqual(['estop', 'jam', 'speed', 'temp'])
  })
  it('a duplicate frame ID fails with a reason', () => {
    const p29 = net(29)
    const p: NetProject = { ...p29.solution, frames: p29.solution.frames!.map((f) => (f.id === 'jam' ? { ...f, canId: '0x010' } : f)) }
    expect(checkNet(p, p29.checks).results[0].message).toContain('unique')
  })
})
