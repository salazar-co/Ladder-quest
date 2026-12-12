import { describe, expect, it } from 'vitest'
import { scan, validate } from '../engine'
import { inputsFrom } from '../game/io'
import { BENCH_PROGRAM, BENCH_TAGS } from './bench'

const inputs = (held: string[], switches = {}) => inputsFrom(BENCH_TAGS, { held: new Set(held), switches })

describe('practice bench', () => {
  it('reads a normally closed button as ON until pressed', () => {
    expect(inputs([]).Stop_PB).toBe(true)
    expect(inputs(['Stop_PB']).Stop_PB).toBe(false)
    expect(inputs(['Start_PB']).Start_PB).toBe(true)
  })

  it('reads switches from their position', () => {
    expect(inputs([], { Selector_Sw: true }).Selector_Sw).toBe(true)
  })

  it('starts with a valid program that runs the motor', () => {
    expect(validate(BENCH_PROGRAM, BENCH_TAGS)).toEqual([])
    const started = scan(BENCH_PROGRAM, {}, inputs(['Start_PB'])).tags
    expect(started.Motor).toBe(true)
    expect(scan(BENCH_PROGRAM, started, inputs([])).tags.Motor).toBe(true)
  })
})
