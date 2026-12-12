import { describe, expect, it } from 'vitest'
import { OTE, OTL, OTU, XIC, XIO, branch, rung } from './build'
import { scan } from './scan'
import type { Program, TagValues } from './types'

const run = (program: Program, tags: TagValues, inputs: TagValues = {}) => scan(program, tags, inputs).tags

describe('scan: basic instructions', () => {
  const lamp: Program = { rungs: [rung(XIC('Button'), OTE('Lamp'))] }

  it('XIC passes power only when its tag is on', () => {
    expect(run(lamp, { Button: false, Lamp: false }).Lamp).toBe(false)
    expect(run(lamp, { Button: true, Lamp: false }).Lamp).toBe(true)
  })

  it('XIO passes power only when its tag is off', () => {
    const p: Program = { rungs: [rung(XIO('EStop'), OTE('Lamp'))] }
    expect(run(p, { EStop: false }).Lamp).toBe(true)
    expect(run(p, { EStop: true }).Lamp).toBe(false)
  })

  it('OTE turns its tag off again when the rung goes false', () => {
    expect(run(lamp, { Button: false, Lamp: true }).Lamp).toBe(false)
  })

  it('OTL and OTU only act when the rung is true', () => {
    const p: Program = {
      rungs: [rung(XIC('Set'), OTL('Bit')), rung(XIC('Reset'), OTU('Bit'))],
    }
    let tags = run(p, { Set: true, Reset: false, Bit: false })
    expect(tags.Bit).toBe(true)
    tags = run(p, { ...tags, Set: false })
    expect(tags.Bit).toBe(true) // stays latched
    tags = run(p, { ...tags, Reset: true })
    expect(tags.Bit).toBe(false)
  })

  it('treats unknown tags as off', () => {
    expect(run(lamp, {}).Lamp).toBe(false)
  })
})

describe('scan: series and branches', () => {
  it('series instructions act as AND', () => {
    const p: Program = { rungs: [rung(XIC('A'), XIC('B'), OTE('Out'))] }
    expect(run(p, { A: true, B: false }).Out).toBe(false)
    expect(run(p, { A: true, B: true }).Out).toBe(true)
  })

  it('a branch acts as OR', () => {
    const p: Program = { rungs: [rung(branch([XIC('A')], [XIC('B')]), OTE('Out'))] }
    expect(run(p, { A: false, B: false }).Out).toBe(false)
    expect(run(p, { A: false, B: true }).Out).toBe(true)
    expect(run(p, { A: true, B: false }).Out).toBe(true)
  })

  it('writes outputs on every branch path, true or false', () => {
    const p: Program = { rungs: [rung(XIC('A'), branch([OTE('Out1')], [XIO('B'), OTE('Out2')]))] }
    expect(run(p, { A: true, B: true, Out1: false, Out2: true })).toMatchObject({ Out1: true, Out2: false })
    expect(run(p, { A: false, Out1: true, Out2: true })).toMatchObject({ Out1: false, Out2: false })
  })
})

describe('scan: the scan cycle', () => {
  it('applies inputs before solving', () => {
    const p: Program = { rungs: [rung(XIC('Button'), OTE('Lamp'))] }
    expect(run(p, { Button: false }, { Button: true }).Lamp).toBe(true)
  })

  it('lets a rung see what a rung above it wrote in the same scan', () => {
    const p: Program = { rungs: [rung(XIC('A'), OTE('Mid')), rung(XIC('Mid'), OTE('Out'))] }
    expect(run(p, { A: true }).Out).toBe(true)
  })

  it('does not let a rung see what a rung below it writes until the next scan', () => {
    const p: Program = { rungs: [rung(XIC('Mid'), OTE('Out')), rung(XIC('A'), OTE('Mid'))] }
    const first = run(p, { A: true })
    expect(first).toMatchObject({ Mid: true, Out: false })
    expect(run(p, first).Out).toBe(true)
  })

  it('lets the last OTE on a tag win (duplicate outputs)', () => {
    const p: Program = { rungs: [rung(XIC('A'), OTE('Out')), rung(XIC('B'), OTE('Out'))] }
    expect(run(p, { A: true, B: false }).Out).toBe(false)
  })

  it('does not modify the tags or inputs it was given', () => {
    const p: Program = { rungs: [rung(XIC('Button'), OTE('Lamp'))] }
    const tags = { Button: false, Lamp: false }
    const inputs = { Button: true }
    scan(p, tags, inputs)
    expect(tags).toEqual({ Button: false, Lamp: false })
    expect(inputs).toEqual({ Button: true })
  })
})

describe('scan: motor start/stop seal-in', () => {
  // Classic three-wire control: Start is a normally open button, Stop is a
  // normally closed button (so its input is ON when not pressed).
  const motor: Program = {
    rungs: [rung(branch([XIC('Start')], [XIC('Motor')]), XIC('Stop'), OTE('Motor'))],
  }

  it('starts, seals in, and stops', () => {
    let tags: TagValues = { Start: false, Stop: true, Motor: false }

    tags = run(motor, tags, { Start: true })
    expect(tags.Motor).toBe(true)

    tags = run(motor, tags, { Start: false })
    expect(tags.Motor).toBe(true) // sealed in

    tags = run(motor, tags, { Stop: false })
    expect(tags.Motor).toBe(false)

    tags = run(motor, tags, { Stop: true })
    expect(tags.Motor).toBe(false) // stays off until Start again
  })
})

describe('scan: power trace', () => {
  it('records power out of every element by path', () => {
    const p: Program = { rungs: [rung(branch([XIC('A')], [XIC('B')]), XIO('C'), OTE('Out'))] }
    const { trace } = scan(p, { A: false, B: true, C: false })
    expect(trace).toEqual({
      '0.0.b0.0': false,
      '0.0.b1.0': true,
      '0.0': true,
      '0.1': true,
      '0.2': true,
    })
  })
})
