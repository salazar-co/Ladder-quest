import { bit, type TagValues } from '../engine'
import type { IoTag } from '../game/io'

/** A tag's value as shown in the tag table. */
export function tagValueText(t: IoTag, values: TagValues): string {
  if (t.type === 'BOOL') return bit(values, t.name) ? 'ON (1)' : 'OFF (0)'
  if (t.type === 'DINT') return String(Math.round(Number(values[t.name] ?? 0)))
  if (t.type === 'REAL') return Number(values[t.name] ?? 0).toFixed(2)
  const acc = Number(values[`${t.name}.ACC`] ?? 0)
  const pre = Number(values[`${t.name}.PRE`] ?? 0)
  const dn = bit(values, `${t.name}.DN`) ? ' · DN' : ''
  if (t.type === 'TIMER') return `${(acc / 1000).toFixed(1)} / ${(pre / 1000).toFixed(1)} s${dn}`
  return `${acc} / ${pre}${dn}`
}
