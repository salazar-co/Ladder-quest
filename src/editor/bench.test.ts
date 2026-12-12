import { describe, expect, it } from 'vitest'
import { scan, validate } from '../engine'
import { BENCH_PROGRAM, BENCH_TAGS, benchInputs } from './bench'

describe('practice bench', () => {
  it('reads a normally closed button as ON until pressed', () => {
    expect(benchInputs(new Set(), {}).Stop_PB).toBe(true)
    expect(benchInputs(new Set(['Stop_PB']), {}).Stop_PB).toBe(false)
    expect(benchInputs(new Set(['Start_PB']), {}).Start_PB).toBe(true)
  })

  it('reads switches from their position', () => {
    expect(benchInputs(new Set(), { Selector_Sw: true }).Selector_Sw).toBe(true)
  })

  it('starts with a valid program that runs the motor', () => {
    expect(validate(BENCH_PROGRAM, BENCH_TAGS)).toEqual([])
    const started = scan(BENCH_PROGRAM, {}, benchInputs(new Set(['Start_PB']), {})).tags
    expect(started.Motor).toBe(true)
    expect(scan(BENCH_PROGRAM, started, benchInputs(new Set(), {})).tags.Motor).toBe(true)
  })
})
