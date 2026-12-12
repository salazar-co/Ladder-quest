import { describe, expect, it } from 'vitest'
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
})
