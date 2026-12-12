import { describe, expect, it } from 'vitest'
import { SCAN_TIME_MS } from '../engine'
import { checkRunner } from '../game/checker'
import { LEVELS } from '../game/levels'
import type { StPlay } from '../game/levelsAdvanced'
import { compile, runSt } from './st'

const check = (src: string, play: StPlay) => {
  const program = compile(src, play.tags)
  return checkRunner((v, i) => runSt(program, play.tags, v, i, SCAN_TIME_MS), play.tags, play.tests, { plant: play.plant, initial: play.initial })
}

describe('structured text levels', () => {
  const stLevels = LEVELS.filter((l) => l.st)
  it('there are four', () => expect(stLevels).toHaveLength(4))
  for (const level of stLevels) {
    const play = level.st!
    describe(level.machine, () => {
      it('passes with its solution', () => {
        const r = check(play.solution, play)
        expect(r.results.filter((x) => !x.passed)).toEqual([])
      })
      it('starting code compiles but fails', () => expect(check(play.start, play).passed).toBe(false))
    })
  }
})
