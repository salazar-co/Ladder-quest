import { describe, expect, it } from 'vitest'
import { CTU, OTE, OTL, OTU, RES, TON, XIC, XIO, branch, rung } from '../engine'
import { checkProgram } from './checker'
import { LEVELS } from './levels'

describe('LEVELS', () => {
  it('is numbered 1..n with no gaps', () => {
    expect(LEVELS.map((l) => l.number)).toEqual(LEVELS.map((_, i) => i + 1))
  })

  it('gives every level a goal and at least one thing it teaches', () => {
    for (const level of LEVELS) {
      expect(level.goal.length).toBeGreaterThan(0)
      expect(level.teaches.length).toBeGreaterThan(0)
    }
  })

  for (const level of LEVELS.filter((l) => l.play)) {
    const play = level.play!
    describe(`level ${level.number}: ${level.machine}`, () => {
      it('passes with its own solution', () => {
        expect(checkProgram(play.solution, play.tags, play.tests, { plant: play.plant, initial: play.initial })).toMatchObject({ passed: true, problems: [] })
      })

      it('fails with its starting program', () => {
        expect(checkProgram(play.start, play.tags, play.tests, { plant: play.plant, initial: play.initial }).passed).toBe(false)
      })

      it('only uses its own tags on devices', () => {
        const names = new Set(play.tags.map((t) => t.name))
        for (const d of play.devices) {
          if (d.kind === 'tank') expect(play.plant?.initial).toHaveProperty(d.tag)
          else if (d.kind === 'drive') expect(play.plant?.initial).toHaveProperty('freq')
          else expect(names.has(d.tag)).toBe(true)
        }
      })
    })
  }
})

describe('level checks catch common mistakes', () => {
  const [l1, l2, l3] = LEVELS.map((l) => l.play!)

  it('level 1: a latched lamp fails the release test', () => {
    const result = checkProgram({ rungs: [rung(XIC('Button'), OTL('Lamp'))] }, l1.tags, l1.tests)
    expect(result.passed).toBe(false)
    expect(result.results.find((r) => !r.passed)?.message).toContain('stayed on')
  })

  it('level 2: putting the lamp test behind the E-stop fails', () => {
    const p = { rungs: [rung(branch([XIC('Run_Switch')], [XIC('Lamp_Test')]), XIO('E_Stop'), OTE('Running_Lamp'))] }
    const failed = checkProgram(p, l2.tags, l2.tests).results.filter((r) => !r.passed)
    expect(failed.map((r) => r.name)).toEqual(['Lamp test lights the lamp any time'])
  })

  it('level 3: no seal-in fails with a helpful message', () => {
    const result = checkProgram({ rungs: [rung(XIC('Start_PB'), XIC('Stop_PB'), OTE('Fan_Motor'))] }, l3.tags, l3.tests)
    expect(result.results[0].message).toContain('let go of Start')
  })

  it('level 3: the latch/unlatch answer also passes', () => {
    const p = { rungs: [rung(XIC('Start_PB'), OTL('Fan_Motor')), rung(XIO('Stop_PB'), OTU('Fan_Motor'))] }
    expect(checkProgram(p, l3.tags, l3.tests).passed).toBe(true)
  })

  it('reports validation problems instead of running', () => {
    const result = checkProgram({ rungs: [rung(XIC('Button'))] }, l1.tags, l1.tests)
    expect(result.problems).toHaveLength(1)
    expect(result.results).toEqual([])
  })
})

describe('timer and counter levels catch common mistakes', () => {
  const [, , , l4, l5] = LEVELS.map((l) => l.play!)

  it('level 4: driving the fan straight from the on-delay fails the run-on test', () => {
    const p = { rungs: [rung(XIC('Heat_Switch'), OTE('Heater')), rung(XIC('Heater'), TON('Fan_Delay', 5000)), rung(XIC('Fan_Delay.DN'), OTE('Fan'))] }
    const failed = checkProgram(p, l4.tags, l4.tests).results.filter((r) => !r.passed)
    expect(failed.map((r) => r.message)).toEqual(['The fan stopped the moment the heater turned off. It should run on for 10 seconds.'])
  })

  it('level 5: forgetting to stop the conveyor when full fails', () => {
    const p = {
      rungs: [
        rung(branch([XIC('Start_PB')], [XIC('Conveyor')]), XIC('Stop_PB'), OTE('Conveyor')),
        rung(XIC('Box_Eye'), CTU('Box_Count', 6)),
        rung(XIC('Box_Count.DN'), OTE('Full_Lamp')),
        rung(XIC('Reset_PB'), RES('Box_Count')),
      ],
    }
    const failed = checkProgram(p, l5.tags, l5.tests).results.filter((r) => !r.passed)
    expect(failed.map((r) => r.name)).toEqual(['Six boxes fill the crate'])
  })
})
