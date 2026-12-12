import { describe, expect, it } from 'vitest'
import { OTE, XIC, rung } from '../engine'
import { checkProgram } from './checker'
import { drivePlant } from './drive'
import { LEVELS } from './levels'

describe('drive model', () => {
  const plant = drivePlant('D', 'Blocked')
  const run = (s = plant.initial, out: Record<string, boolean | number> = {}, scans = 1) => {
    for (let i = 0; i < scans; i++) s = plant.step(s, out, 100)
    return s
  }

  it('starts on Start, keeps running, and ramps to the command', () => {
    let s = run(undefined, { 'D:O.Start': true, 'D:O.FreqCommand': 3000 })
    s = run(s, { 'D:O.FreqCommand': 3000 }, 20)
    expect(plant.sensors(s)).toMatchObject({ 'D:I.Active': true, 'D:I.OutputFreq': 3000 })
  })

  it('Stop wins over Start', () => {
    const s = run(undefined, { 'D:O.Start': true, 'D:O.Stop': true })
    expect(plant.sensors(s)['D:I.Active']).toBe(false)
  })

  it('faults when blocked and only clears once unblocked, without restarting', () => {
    let s = run(undefined, { 'D:O.Start': true, Blocked: true }, 12)
    expect(plant.sensors(s)).toMatchObject({ 'D:I.Faulted': true, 'D:I.FaultCode': 7, 'D:I.Active': false })
    s = run(s, { 'D:O.ClearFaults': true, Blocked: true })
    expect(plant.sensors(s)['D:I.Faulted']).toBe(true)
    s = run(s, { Blocked: false })
    s = run(s, { 'D:O.ClearFaults': true })
    expect(plant.sensors(s)).toMatchObject({ 'D:I.Faulted': false, 'D:I.Active': false })
  })
})

describe('drive levels catch common mistakes', () => {
  const control = LEVELS.find((l) => l.number === 23)!.play!
  const faults = LEVELS.find((l) => l.number === 24)!.play!
  const opts = (p: typeof control) => ({ plant: p.plant, initial: p.initial })

  it('sending the dial in Hz instead of 0.01 Hz fails with the units hint', () => {
    const p = {
      rungs: [
        ...control.solution.rungs.slice(0, 2),
        rung({ kind: 'instruction' as const, op: 'MOV' as const, tag: '', operands: ['Speed_Set', 'Pump_Drive:O.FreqCommand'] }),
        control.solution.rungs[3],
      ],
    }
    const r = checkProgram(p, control.tags, control.tests, opts(control))
    expect(r.results.find((x) => !x.passed)?.message).toContain('hundredths')
  })

  it('lighting the lamp from the Start command fails the feedback test', () => {
    const p = { rungs: [...control.solution.rungs.slice(0, 3), rung(XIC('Start_PB'), OTE('Running_Lamp'))] }
    const failed = checkProgram(p, control.tags, control.tests, opts(control)).results.filter((x) => !x.passed)
    expect(failed.map((x) => x.name)).toContain('The lamp shows what the drive is really doing')
  })

  it('holding Start on after a reset fails the restart test', () => {
    const p = { rungs: [rung(XIC('Start_PB'), { kind: 'instruction' as const, op: 'OTL' as const, tag: 'Pump_Drive:O.Start' }), ...faults.solution.rungs.slice(1)] }
    const failed = checkProgram(p, faults.tags, faults.tests, opts(faults)).results.filter((x) => !x.passed)
    expect(failed.map((x) => x.name)).toContain('The pump doesn’t restart by itself after a reset')
  })
})
