import { describe, expect, it } from 'vitest'
import { CTU, OTE, RES, TOF, TON, XIC, rung } from './build'
import { scan } from './scan'
import type { Program, TagValues } from './types'

/** Run `n` scans of 100 ms with the given inputs. */
function runFor(program: Program, tags: TagValues, inputs: TagValues, n: number): TagValues {
  let t = tags
  for (let i = 0; i < n; i++) t = scan(program, t, inputs).tags
  return t
}

describe('TON (on-delay timer)', () => {
  const p: Program = { rungs: [rung(XIC('Go'), TON('T', 1000)), rung(XIC('T.DN'), OTE('Out'))] }

  it('times while the rung is true and sets DN at the preset', () => {
    let t = runFor(p, {}, { Go: true }, 5)
    expect(t).toMatchObject({ 'T.EN': true, 'T.TT': true, 'T.DN': false, 'T.ACC': 500, 'T.PRE': 1000, Out: false })
    t = runFor(p, t, { Go: true }, 5)
    expect(t).toMatchObject({ 'T.TT': false, 'T.DN': true, 'T.ACC': 1000, Out: true })
    t = runFor(p, t, { Go: true }, 5)
    expect(t['T.ACC']).toBe(1000) // stops at the preset
  })

  it('resets as soon as the rung goes false', () => {
    let t = runFor(p, {}, { Go: true }, 7)
    t = runFor(p, t, { Go: false }, 1)
    expect(t).toMatchObject({ 'T.EN': false, 'T.TT': false, 'T.DN': false, 'T.ACC': 0 })
  })

  it('uses the scan time it is given', () => {
    const t = scan(p, {}, { Go: true }, 250).tags
    expect(t['T.ACC']).toBe(250)
  })
})

describe('TOF (off-delay timer)', () => {
  const p: Program = { rungs: [rung(XIC('Go'), TOF('T', 1000)), rung(XIC('T.DN'), OTE('Out'))] }

  it('is done right away while the rung is true', () => {
    const t = runFor(p, {}, { Go: true }, 1)
    expect(t).toMatchObject({ 'T.EN': true, 'T.DN': true, 'T.ACC': 0, Out: true })
  })

  it('keeps DN on for the preset after the rung goes false', () => {
    let t = runFor(p, {}, { Go: true }, 2)
    t = runFor(p, t, { Go: false }, 9)
    expect(t).toMatchObject({ 'T.EN': false, 'T.TT': true, 'T.DN': true, 'T.ACC': 900, Out: true })
    t = runFor(p, t, { Go: false }, 1)
    expect(t).toMatchObject({ 'T.TT': false, 'T.DN': false, Out: false })
  })

  it('does nothing if the rung was never true', () => {
    const t = runFor(p, {}, { Go: false }, 5)
    expect(t).toMatchObject({ 'T.DN': false, 'T.TT': false })
  })

  it('starts over if the rung goes true again while timing', () => {
    let t = runFor(p, {}, { Go: true }, 1)
    t = runFor(p, t, { Go: false }, 5)
    t = runFor(p, t, { Go: true }, 1)
    expect(t).toMatchObject({ 'T.DN': true, 'T.ACC': 0 })
  })
})

describe('CTU and RES', () => {
  const p: Program = {
    rungs: [rung(XIC('Eye'), CTU('C', 3)), rung(XIC('C.DN'), OTE('Full')), rung(XIC('Clear'), RES('C'))],
  }

  const pulse = (t: TagValues) => runFor(p, runFor(p, t, { Eye: true }, 2), { Eye: false }, 2)

  it('counts each false-to-true change once, not every scan', () => {
    let t = runFor(p, {}, { Eye: true }, 10)
    expect(t['C.ACC']).toBe(1)
    t = pulse(runFor(p, t, { Eye: false }, 1))
    expect(t['C.ACC']).toBe(2)
  })

  it('sets DN at the preset and keeps counting past it', () => {
    let t: TagValues = {}
    for (let i = 0; i < 3; i++) t = pulse(t)
    expect(t).toMatchObject({ 'C.ACC': 3, 'C.DN': true, Full: true })
    t = pulse(t)
    expect(t['C.ACC']).toBe(4)
  })

  it('RES clears the count and DN', () => {
    let t: TagValues = {}
    for (let i = 0; i < 3; i++) t = pulse(t)
    t = runFor(p, t, { Clear: true }, 1)
    expect(t).toMatchObject({ 'C.ACC': 0, 'C.DN': false })
    t = runFor(p, t, { Clear: false }, 1)
    expect(t.Full).toBe(false)
  })

  it('RES also resets a timer', () => {
    const tp: Program = { rungs: [rung(XIC('Go'), TOF('T', 1000)), rung(XIC('Clear'), RES('T'))] }
    let t = runFor(tp, {}, { Go: true }, 1)
    t = runFor(tp, t, { Go: false, Clear: true }, 1)
    expect(t).toMatchObject({ 'T.DN': false, 'T.ACC': 0 })
  })
})
