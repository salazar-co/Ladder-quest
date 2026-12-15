import { describe, expect, it } from 'vitest'
import type { TagValues } from '../engine'
import type { IoTag } from '../game/io'
import { compile, runSt, tryCompile } from './st'

const tags: IoTag[] = [
  { name: 'Start_PB', type: 'BOOL', io: 'input' },
  { name: 'Stop_PB', type: 'BOOL', io: 'input' },
  { name: 'Motor', type: 'BOOL', io: 'output' },
  { name: 'Level', type: 'REAL', io: 'internal' },
  { name: 'Raw', type: 'DINT', io: 'input' },
  { name: 'Step', type: 'DINT', io: 'internal' },
  { name: 'T1', type: 'TIMER', io: 'internal' },
  { name: 'C1', type: 'COUNTER', io: 'internal' },
]

const run = (src: string, values: TagValues = {}, inputs: TagValues = {}, dt = 100) => runSt(compile(src, tags), tags, values, inputs, dt)

describe('structured text', () => {
  it('assigns boolean logic', () => {
    const src = 'Motor := (Start_PB OR Motor) AND Stop_PB;'
    let v = run(src, {}, { Start_PB: true, Stop_PB: true })
    expect(v.Motor).toBe(true)
    v = run(src, v, { Start_PB: false, Stop_PB: true })
    expect(v.Motor).toBe(true)
    v = run(src, v, { Stop_PB: false })
    expect(v.Motor).toBe(false)
  })

  it('does math with precedence and rounds DINTs', () => {
    expect(run('Level := (Raw - 4000) / 160.0;', {}, { Raw: 12000 }).Level).toBe(50)
    expect(run('Step := 2 + 3 * 4 MOD 5;').Step).toBe(4)
    expect(run('Step := 7 / 2;').Step).toBe(4)
    expect(run('Level := -2 + 1;').Level).toBe(-1)
  })

  it('runs IF / ELSIF / ELSE', () => {
    const src = `IF Raw < 10 THEN Step := 1; ELSIF Raw < 20 THEN Step := 2; ELSE Step := 3; END_IF;`
    expect(run(src, {}, { Raw: 5 }).Step).toBe(1)
    expect(run(src, {}, { Raw: 15 }).Step).toBe(2)
    expect(run(src, {}, { Raw: 25 }).Step).toBe(3)
  })

  it('runs CASE with lists, ranges and ELSE', () => {
    const src = `CASE Raw OF
      0: Step := 10;
      1, 2: Step := 20;
      3..5: Step := 30;
         Motor := TRUE;
    ELSE Step := 99;
    END_CASE`
    expect(run(src, {}, { Raw: 0 }).Step).toBe(10)
    expect(run(src, {}, { Raw: 2 }).Step).toBe(20)
    expect(run(src, {}, { Raw: 4 })).toMatchObject({ Step: 30, Motor: true })
    expect(run(src, {}, { Raw: 8 }).Step).toBe(99)
  })

  it('times with a timer call and T# literals', () => {
    const src = 'T1(IN := Start_PB, PT := T#1s); Motor := T1.DN;'
    let v: TagValues = {}
    for (let i = 0; i < 9; i++) v = run(src, v, { Start_PB: true })
    expect(v).toMatchObject({ Motor: false, 'T1.TT': true, 'T1.ACC': 900 })
    v = run(src, v, { Start_PB: true })
    expect(v).toMatchObject({ Motor: true, 'T1.DN': true })
    v = run(src, v, { Start_PB: false })
    expect(v).toMatchObject({ Motor: false, 'T1.ACC': 0 })
  })

  it('counts rising edges and resets', () => {
    const src = 'C1(CU := Start_PB, PV := 2, R := Stop_PB); Motor := C1.DN;'
    let v: TagValues = {}
    for (const on of [true, true, false, true]) v = run(src, v, { Start_PB: on })
    expect(v).toMatchObject({ 'C1.ACC': 2, Motor: true })
    v = run(src, v, { Stop_PB: true })
    expect(v['C1.ACC']).toBe(0)
  })

  it('ignores comments and is case-insensitive', () => {
    expect(run('(* a\ncomment *) // another\nif true then motor := TRUE; end_if').Motor).toBe(true)
  })

  it('gives friendly errors with line numbers', () => {
    const err = (src: string) => tryCompile(src, tags).error
    expect(err('Motor = TRUE;')).toBe('Line 1: use := to assign a value. A single = compares two values')
    expect(err('\nPump := TRUE;')).toBe('Line 2: there’s no tag called Pump')
    expect(err('Start_PB := TRUE;')).toContain('is an input')
    expect(err('Motor := TRUE')).toContain('expected ; at the end of the statement')
    expect(err('IF Motor THEN Step := 1;')).toContain('expected END_IF')
    expect(err('T1.DN := TRUE;')).toContain('set by the timer itself')
    expect(err('Motor := T1;')).toContain('Use a member such as T1.DN')
    expect(err('T1(IN := Motor);')).toContain('needs PT')
    expect(err('Motor(IN := TRUE);')).toContain('Only timers and counters can be called')
  })
})

describe('module addresses in ST', () => {
  it('reads Local:1:I.Data.0 as the alias tag that uses it', () => {
    const tags: IoTag[] = [
      { name: 'Start_PB', type: 'BOOL', io: 'input' },
      { name: 'Motor', type: 'BOOL', io: 'output' },
    ]
    const program = compile('Local:2:O.Data.0 := Local:1:I.Data.0;', tags)
    expect(runSt(program, tags, {}, { Start_PB: true }, 100).Motor).toBe(true)
  })
})
