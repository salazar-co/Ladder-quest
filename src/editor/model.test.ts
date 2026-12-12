import { describe, expect, it } from 'vitest'
import { OTE, XIC, XIO, branch, rung, type Program } from '../engine'
import {
  addBranchPath,
  addRung,
  getElement,
  insertElement,
  removeBranchPath,
  removeElement,
  removeRung,
  setTag,
  traceKey,
  wrapInBranch,
} from './model'

const base: Program = { rungs: [rung(XIC('A'), OTE('Out'))] }
const top = { rung: 0, steps: [] }

describe('editor model', () => {
  it('inserts an element into a rung', () => {
    const p = insertElement(base, top, 1, XIO('B'))
    expect(p.rungs[0].elements).toEqual([XIC('A'), XIO('B'), OTE('Out')])
    expect(base.rungs[0].elements).toHaveLength(2) // original untouched
  })

  it('inserts into a branch path', () => {
    const p0: Program = { rungs: [rung(branch([XIC('A')], [XIC('B')]), OTE('Out'))] }
    const p = insertElement(p0, { rung: 0, steps: [{ el: 0, path: 1 }] }, 1, XIO('C'))
    expect(p.rungs[0].elements[0]).toEqual(branch([XIC('A')], [XIC('B'), XIO('C')]))
  })

  it('sets a tag', () => {
    const p = setTag(base, { ...top, index: 0 }, 'Start')
    expect(getElement(p, { ...top, index: 0 })).toEqual(XIC('Start'))
  })

  it('wraps an element in a branch with an empty second path', () => {
    const p = wrapInBranch(base, { ...top, index: 0 })
    expect(p.rungs[0].elements[0]).toEqual(branch([XIC('A')], []))
  })

  it('adds and removes branch paths, unwrapping at one path', () => {
    const p0: Program = { rungs: [rung(branch([XIC('A')], [XIC('B')]), OTE('Out'))] }
    const p1 = addBranchPath(p0, { ...top, index: 0 })
    expect(p1.rungs[0].elements[0]).toEqual(branch([XIC('A')], [XIC('B')], []))
    const p2 = removeBranchPath(p1, { ...top, index: 0 }, 2)
    expect(p2).toEqual(p0)
    const p3 = removeBranchPath(p2, { ...top, index: 0 }, 0)
    expect(p3.rungs[0].elements).toEqual([XIC('B'), OTE('Out')])
  })

  it('removing the last element of a branch path removes the path', () => {
    const p0: Program = { rungs: [rung(branch([XIC('A')], [XIC('B')], [XIC('C')]), OTE('Out'))] }
    const p = removeElement(p0, { rung: 0, steps: [{ el: 0, path: 1 }], index: 0 })
    expect(p.rungs[0].elements[0]).toEqual(branch([XIC('A')], [XIC('C')]))
  })

  it('removing the last element of a two-path branch unwraps it', () => {
    const p0: Program = { rungs: [rung(branch([XIC('A')], [XIC('B')]), OTE('Out'))] }
    const p = removeElement(p0, { rung: 0, steps: [{ el: 0, path: 0 }], index: 0 })
    expect(p.rungs[0].elements).toEqual([XIC('B'), OTE('Out')])
  })

  it('adds and removes rungs', () => {
    const p = addRung(base)
    expect(p.rungs).toHaveLength(2)
    expect(p.rungs[1].elements).toEqual([])
    expect(removeRung(p, 0).rungs).toEqual([{ elements: [] }])
  })

  it('builds trace keys that match the scan engine', () => {
    expect(traceKey({ rung: 2, steps: [], index: 1 })).toBe('2.1')
    expect(traceKey({ rung: 0, steps: [{ el: 1, path: 0 }], index: 3 })).toBe('0.1.b0.3')
  })
})

describe('tag choices', async () => {
  const { tagChoices } = await import('./tagChoices')
  const tags = [
    { name: 'In', type: 'BOOL' as const, io: 'input' as const },
    { name: 'Out', type: 'BOOL' as const, io: 'output' as const },
    { name: 'T', type: 'TIMER' as const, io: 'internal' as const },
    { name: 'C', type: 'COUNTER' as const, io: 'internal' as const },
  ]
  it('offers bits and status bits to contacts, and only the right types to outputs', () => {
    expect(tagChoices('XIC', tags)).toEqual(['In', 'Out', 'T.DN', 'T.TT', 'T.EN', 'C.DN', 'C.CU'])
    expect(tagChoices('OTE', tags)).toEqual(['Out'])
    expect(tagChoices('TON', tags)).toEqual(['T'])
    expect(tagChoices('CTU', tags)).toEqual(['C'])
    expect(tagChoices('RES', tags)).toEqual(['T', 'C'])
  })
})
