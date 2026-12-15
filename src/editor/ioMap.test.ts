import { describe, expect, it } from 'vitest'
import { OTE, XIC } from '../engine'
import type { IoTag } from '../game/io'
import { aliasMap, ioModules, resolveAddresses } from './ioMap'

const tags: IoTag[] = [
  { name: 'Start_PB', type: 'BOOL', io: 'input' },
  { name: 'Stop_PB', type: 'BOOL', io: 'input' },
  { name: 'Motor', type: 'BOOL', io: 'output' },
  { name: 'Seal', type: 'BOOL', io: 'internal' },
  { name: 'Level_Raw', type: 'DINT', io: 'input' },
  { name: 'Speed_Ref', type: 'REAL', io: 'output' },
  { name: 'Drive:O.FreqCommand', type: 'DINT', io: 'output' },
]

describe('I/O map', () => {
  it('puts each I/O tag on a module point in fixed slots', () => {
    const m = aliasMap(tags)
    expect(m.get('Start_PB')).toBe('Local:1:I.Data.0')
    expect(m.get('Stop_PB')).toBe('Local:1:I.Data.1')
    expect(m.get('Motor')).toBe('Local:2:O.Data.0')
    expect(m.get('Level_Raw')).toBe('Local:3:I.Ch0Data')
    expect(m.get('Speed_Ref')).toBe('Local:4:O.Ch0Data')
    expect(m.has('Seal')).toBe(false)
    expect(m.has('Drive:O.FreqCommand')).toBe(false)
  })

  it('keeps slot numbers when a level has no outputs', () => {
    const mods = ioModules([{ name: 'A', type: 'REAL', io: 'input' }])
    expect(mods.map((x) => x.slot)).toEqual([3])
  })

  it('adds another module after 16 points', () => {
    const many: IoTag[] = Array.from({ length: 17 }, (_, i) => ({ name: `In${i}`, type: 'BOOL', io: 'input' }))
    const mods = ioModules(many)
    expect(mods.map((x) => x.base)).toEqual(['Local:1:I', 'Local:5:I'])
    expect(aliasMap(many).get('In16')).toBe('Local:5:I.Data.0')
  })

  it('turns typed addresses into alias tags', () => {
    expect(resolveAddresses([XIC('local:1:i.data.0'), OTE('Local:2:O.Data.0')], tags)).toEqual([XIC('Start_PB'), OTE('Motor')])
  })
})
