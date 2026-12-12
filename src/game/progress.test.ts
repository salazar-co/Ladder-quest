import { describe, expect, it } from 'vitest'
import { OTE, XIC, rung } from '../engine'
import { loadProgress, markComplete, saveProgram, type Store } from './progress'

function memoryStore(): Store & { data: Map<string, string> } {
  const data = new Map<string, string>()
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) }
}

describe('progress', () => {
  it('starts empty', () => {
    expect(loadProgress(memoryStore())).toEqual({ completed: [], programs: {} })
  })

  it('remembers completed levels once each, in order', () => {
    const s = memoryStore()
    markComplete(3, s)
    markComplete(1, s)
    markComplete(3, s)
    expect(loadProgress(s).completed).toEqual([1, 3])
  })

  it('saves and clears a level program', () => {
    const s = memoryStore()
    const program = { rungs: [rung(XIC('Button'), OTE('Lamp'))] }
    saveProgram(1, program, s)
    expect(loadProgress(s).programs[1]).toEqual(program)
    saveProgram(1, null, s)
    expect(loadProgress(s).programs[1]).toBeUndefined()
  })

  it('survives corrupt or missing storage', () => {
    const s = memoryStore()
    s.data.set('ladder-quest:progress:v1', '{not json')
    expect(loadProgress(s)).toEqual({ completed: [], programs: {} })
    expect(loadProgress(null)).toEqual({ completed: [], programs: {} })
  })
})
