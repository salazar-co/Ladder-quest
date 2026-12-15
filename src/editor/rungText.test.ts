import { describe, expect, it } from 'vitest'
import { CTU, OTE, OTL, TON, XIC, XIO, branch, type Element } from '../engine'
import { RungTextError, parseRung, rungToText } from './rungText'

const mov = (src: string, dest: string): Element => ({ kind: 'instruction', op: 'MOV', tag: '', operands: [src, dest] })

describe('rung text', () => {
  it('writes a seal-in rung in Logix neutral text', () => {
    const rung = [branch([XIC('Start')], [XIC('Motor')]), XIO('Stop'), OTE('Motor')]
    expect(rungToText(rung)).toBe('[XIC(Start),XIC(Motor)]XIO(Stop)OTE(Motor);')
  })

  it('writes timers with preset and accumulator, and ? for blanks', () => {
    expect(rungToText([XIC(''), TON('Fan_Delay', 5000)])).toBe('XIC(?)TON(Fan_Delay,5000,0);')
    expect(rungToText([{ kind: 'instruction', op: 'CTU', tag: 'Boxes' }])).toBe('CTU(Boxes,?,0);')
    expect(rungToText([mov('42', '')])).toBe('MOV(42,?);')
    expect(rungToText([])).toBe(';')
  })

  it('reads back what it writes', () => {
    const rungs: Element[][] = [
      [branch([XIC('Start')], [XIC('Motor')], []), XIO('Stop'), OTE('Motor')],
      [XIC('A'), branch([XIC('B'), branch([XIC('C')], [XIO('D')])], [XIO('E')]), TON('T1', 2500)],
      [XIC('Box_Eye'), CTU('Boxes', 10)],
      [mov('Level.ACC', 'Speed')],
      [],
    ]
    for (const r of rungs) expect(parseRung(rungToText(r))).toEqual(r)
  })

  it('reads the space-separated form with BST / NXB / BND', () => {
    expect(parseRung('BST XIC Start NXB XIC Motor BND XIO Stop OTE Motor')).toEqual([
      branch([XIC('Start')], [XIC('Motor')]),
      XIO('Stop'),
      OTE('Motor'),
    ])
    expect(parseRung('xic Run TON Fan_Delay 5000 0 OTL Alarm')).toEqual([XIC('Run'), TON('Fan_Delay', 5000), OTL('Alarm')])
    expect(parseRung('MOV 5 Speed')).toEqual([mov('5', 'Speed')])
  })

  it('tolerates spaces and a missing semicolon', () => {
    expect(parseRung('  XIC( Start ) OTE(Motor) ')).toEqual([XIC('Start'), OTE('Motor')])
  })

  it('explains mistakes in plain language', () => {
    const msg = (t: string) => {
      try {
        parseRung(t)
      } catch (e) {
        expect(e).toBeInstanceOf(RungTextError)
        return (e as Error).message
      }
      return 'no error'
    }
    expect(msg('XYZ(A)')).toMatch(/isn't an instruction/)
    expect(msg('[XIC(A),XIC(B)')).toMatch(/needs a “]”/)
    expect(msg('[XIC(A)]')).toMatch(/at least two paths/)
    expect(msg('XIC(A)]')).toMatch(/outside of a branch/)
    expect(msg('XIC(A')).toMatch(/closing/)
    expect(msg('TON(T,abc,0)')).toMatch(/preset/)
    expect(msg('XIC(A,B)')).toMatch(/one tag/)
    expect(msg('OTE(A); OTE(B)')).toMatch(/after the “;”/)
  })
})
