import { describe, expect, it } from 'vitest'
import { OTE, XIC, branch, rung } from './build'
import type { Program, TagDefinition } from './types'
import { validate } from './validate'

const tags: TagDefinition[] = [
  { name: 'Button', type: 'BOOL' },
  { name: 'Lamp', type: 'BOOL' },
]

describe('validate', () => {
  it('accepts a correct program', () => {
    expect(validate({ rungs: [rung(XIC('Button'), OTE('Lamp'))] }, tags)).toEqual([])
  })

  it('accepts a rung that ends in a branch of outputs', () => {
    expect(validate({ rungs: [rung(XIC('Button'), branch([OTE('Lamp')], [OTE('Button')]))] }, tags)).toEqual([])
  })

  it('flags an empty rung', () => {
    expect(validate({ rungs: [rung()] }, tags)).toEqual([{ rung: 0, message: expect.stringContaining('empty') }])
  })

  it('flags an unknown tag', () => {
    const p: Program = { rungs: [rung(XIC('Buton'), OTE('Lamp'))] }
    expect(validate(p, tags)).toEqual([{ rung: 0, message: expect.stringContaining('"Buton"') }])
  })

  it('flags a missing tag', () => {
    const p: Program = { rungs: [rung(XIC(''), OTE('Lamp'))] }
    expect(validate(p, tags)[0].message).toContain('has no tag')
  })

  it('flags a rung with no output at the end', () => {
    const p: Program = { rungs: [rung(OTE('Lamp'), XIC('Button'))] }
    expect(validate(p, tags)[0].message).toContain("doesn't end with an output")
  })

  it('flags bad branches', () => {
    const p: Program = { rungs: [rung(branch([XIC('Button')]), OTE('Lamp')), rung(branch([XIC('Button')], []), OTE('Lamp'))] }
    const problems = validate(p, tags)
    expect(problems.map((x) => x.rung)).toEqual([0, 1])
    expect(problems[0].message).toContain('only one path')
    expect(problems[1].message).toContain('empty branch path')
  })
})

describe('validate: timers and counters', () => {
  const tt: TagDefinition[] = [
    { name: 'Go', type: 'BOOL' },
    { name: 'Out', type: 'BOOL' },
    { name: 'T', type: 'TIMER' },
    { name: 'C', type: 'COUNTER' },
  ]
  const one = (p: Program) => validate(p, tt).map((x) => x.message)

  it('accepts timers, counters and their status bits', () => {
    const p: Program = {
      rungs: [
        rung(XIC('Go'), { kind: 'instruction', op: 'TON', tag: 'T', preset: 1000 }),
        rung(XIC('T.DN'), { kind: 'instruction', op: 'CTU', tag: 'C', preset: 3 }),
        rung(XIC('C.DN'), { kind: 'instruction', op: 'RES', tag: 'T' }),
      ],
    }
    expect(one(p)).toEqual([])
  })

  it('flags a timer without a preset', () => {
    expect(one({ rungs: [rung(XIC('Go'), { kind: 'instruction', op: 'TON', tag: 'T' })] })[0]).toContain('needs a preset')
  })

  it('flags the wrong kind of tag', () => {
    expect(one({ rungs: [rung(XIC('Go'), { kind: 'instruction', op: 'TON', tag: 'Out', preset: 5 })] })[0]).toContain('needs a TIMER tag')
    expect(one({ rungs: [rung(XIC('T'), OTE('Out'))] })[0]).toContain('Pick one of its bits')
    expect(one({ rungs: [rung(XIC('Go'), OTE('T'))] })[0]).toContain('BOOL')
    expect(one({ rungs: [rung(XIC('Go.DN'), OTE('Out'))] })[0]).toContain("isn't a bit")
  })
})
