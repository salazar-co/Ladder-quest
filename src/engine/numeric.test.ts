import { describe, expect, it } from 'vitest'
import { OTE, XIC, rung } from './build'
import { scan } from './scan'
import type { Instruction, Op, Program, TagDefinition } from './types'
import { validate } from './validate'

const num = (op: Op, ...operands: string[]): Instruction => ({ kind: 'instruction', op, tag: '', operands })
const once = (p: Program, tags = {}, ints: string[] = []) => scan(p, tags, {}, 100, new Set(ints)).tags

describe('math and move', () => {
  it('MOV copies a number or a tag', () => {
    expect(once({ rungs: [rung(num('MOV', '25', 'Target'))] }).Target).toBe(25)
    expect(once({ rungs: [rung(num('MOV', 'A', 'B'))] }, { A: 7 }).B).toBe(7)
  })

  it('does nothing while the rung is false', () => {
    expect(once({ rungs: [rung(XIC('Go'), num('MOV', '25', 'Target'))] }, { Target: 3 }).Target).toBe(3)
  })

  it('ADD, SUB, MUL and DIV', () => {
    const p: Program = {
      rungs: [rung(num('ADD', 'A', '2', 'Sum')), rung(num('SUB', 'A', '2', 'Diff')), rung(num('MUL', 'A', '2', 'Prod')), rung(num('DIV', 'A', '2', 'Quot'))],
    }
    expect(once(p, { A: 7 })).toMatchObject({ Sum: 9, Diff: 5, Prod: 14, Quot: 3.5 })
  })

  it('rounds results stored in DINT tags', () => {
    expect(once({ rungs: [rung(num('DIV', '7', '2', 'Q'))] }, {}, ['Q']).Q).toBe(4)
  })

  it('divide by zero gives 0 instead of crashing', () => {
    expect(once({ rungs: [rung(num('DIV', '7', '0', 'Q'))] }).Q).toBe(0)
  })

  it('SCP scales a raw 4-20 mA reading to 0-100 %', () => {
    const p: Program = { rungs: [rung(num('SCP', 'Raw', '4000', '20000', '0', '100', 'Level'))] }
    expect(once(p, { Raw: 4000 }).Level).toBe(0)
    expect(once(p, { Raw: 12000 }).Level).toBe(50)
    expect(once(p, { Raw: 20000 }).Level).toBe(100)
  })

  it('reads timer accumulators', () => {
    expect(once({ rungs: [rung(num('MOV', 'T.ACC', 'X'))] }, { 'T.ACC': 1500 }).X).toBe(1500)
  })
})

describe('compares', () => {
  const cmp = (op: Op, a: number, b: number) =>
    once({ rungs: [rung(num(op, 'A', String(b)), OTE('Out'))] }, { A: a }).Out
  it('work like contacts', () => {
    expect([cmp('EQU', 5, 5), cmp('EQU', 5, 6)]).toEqual([true, false])
    expect([cmp('NEQ', 5, 5), cmp('NEQ', 5, 6)]).toEqual([false, true])
    expect([cmp('GRT', 6, 5), cmp('GRT', 5, 5)]).toEqual([true, false])
    expect([cmp('GEQ', 5, 5), cmp('GEQ', 4, 5)]).toEqual([true, false])
    expect([cmp('LES', 4, 5), cmp('LES', 5, 5)]).toEqual([true, false])
    expect([cmp('LEQ', 5, 5), cmp('LEQ', 6, 5)]).toEqual([true, false])
  })

  it('LIM is true when low <= test <= high', () => {
    const lim = (x: number) => once({ rungs: [rung(num('LIM', '24', 'W', '26'), OTE('Ok'))] }, { W: x }).Ok
    expect([lim(23.9), lim(24), lim(25), lim(26), lim(26.1)]).toEqual([false, true, true, true, false])
  })
})

describe('validate numeric instructions', () => {
  const tags: TagDefinition[] = [
    { name: 'A', type: 'DINT' },
    { name: 'R', type: 'REAL' },
    { name: 'B', type: 'BOOL' },
    { name: 'T', type: 'TIMER' },
  ]
  const msg = (ins: Instruction) => validate({ rungs: [rung(ins)] }, tags).map((p) => p.message)

  it('accepts numbers, numeric tags and timer accumulators', () => {
    expect(msg(num('ADD', 'A', 'T.ACC', 'R'))).toEqual([])
  })

  it('flags missing, wrong and literal destinations', () => {
    expect(msg(num('MOV', '5'))[0]).toContain('missing its Dest')
    expect(msg(num('MOV', '5', '6'))[0]).toContain('must be a tag')
    expect(msg(num('MOV', '5', 'B'))[0]).toContain('must be a number tag')
    expect(msg(num('MOV', 'B', 'A'))[0]).toContain("isn't one")
  })

  it('tells you to use a compare on numbers', () => {
    expect(validate({ rungs: [rung(XIC('A'), OTE('B'))] }, tags)[0].message).toContain('Use a compare')
  })
})
