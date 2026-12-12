import { describe, expect, it } from 'vitest'
import { validate } from '../engine'
import { LEVELS } from '../game/levels'
import { checkHmi } from './check'
import type { HmiProject } from './types'

const hmiLevels = LEVELS.filter((l) => l.hmi)

describe('HMI levels', () => {
  it('there are five', () => expect(hmiLevels).toHaveLength(5))

  for (const level of hmiLevels) {
    const play = level.hmi!
    describe(level.machine, () => {
      it('has a valid controller program', () => expect(validate(play.program, play.tags)).toEqual([]))
      it('passes with its solution', () => expect(checkHmi(play.solution, play)).toMatchObject({ passed: true, problems: [] }))
      it('fails from its starting screen', () => expect(checkHmi(play.start, play).passed).toBe(false))
      it('machine devices use real tags', () => {
        for (const d of play.devices) if (d.kind !== 'tank') expect(play.tags.map((t) => t.name)).toContain(d.tag)
      })
    })
  }
})

describe('checkHmi messages', () => {
  const conveyor = hmiLevels[0].hmi!
  const screen = (objects: HmiProject['screens'][0]['objects']): HmiProject => ({ screens: [{ name: 'Main', objects }] })

  it('reports untied objects as problems', () => {
    const r = checkHmi(screen([{ id: 'a', kind: 'button', tag: '', label: 'Start' }]), conveyor)
    expect(r.problems[0]).toContain('isn’t tied to a tag')
  })

  it('stops a button writing to a real output', () => {
    const r = checkHmi(screen([{ id: 'a', kind: 'button', tag: 'Conveyor', label: 'Run' }]), conveyor)
    expect(r.problems[0]).toContain('HMI writes go to internal tags')
  })

  it('explains a wrong object kind', () => {
    const r = checkHmi(screen([{ id: 'a', kind: 'toggle', tag: 'HMI_Start', label: 'Start' }]), conveyor)
    expect(r.results[0].message).toContain('You have a toggle switch tied to HMI_Start, but this needs a push button')
  })

  it('checks entry limits, screens and security', () => {
    const screens = hmiLevels[3].hmi!
    const r = checkHmi(screens.start, screens)
    const msg = (name: string) => r.results.find((x) => x.name === name)?.message
    expect(msg('Setpoint on Setup')).toBe('It’s on the Main screen, but it belongs on the Setup screen.')
    expect(msg('Setpoint is Maintenance only')).toContain('Set its security to Maintenance')
    expect(r.results.find((x) => x.name === 'Setpoint limits kept')?.passed).toBe(true)
  })

  it('the diagnose level reports all three complaints', () => {
    const d = hmiLevels[4].hmi!
    expect(checkHmi(d.start, d).results.filter((x) => !x.passed)).toHaveLength(3)
  })
})
