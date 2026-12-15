import type { ReactNode } from 'react'
import type { IoTag } from '../game/io'

const KEYWORDS = new Set(['IF', 'THEN', 'ELSIF', 'ELSE', 'END_IF', 'CASE', 'OF', 'END_CASE', 'AND', 'OR', 'XOR', 'NOT', 'MOD', 'TRUE', 'FALSE'])

/** Named arguments of timer and counter calls: My_Timer(IN := ..., PT := ...). */
const PARAMS = new Set(['IN', 'PT', 'CU', 'PV', 'R'])

const TOKEN = /(\(\*[\s\S]*?(?:\*\)|$))|(\/\/[^\n]*)|(T#\d+(?:\.\d+)?(?:ms|s|m))|(Local:\d+:[IO]\.[A-Za-z0-9_.]+)|([A-Za-z_]\w*(?:\.[A-Za-z_]\w*)?)|(\d+(?:\.\d+)?)/gi

/** Colour structured text like a Logix ST editor: keywords blue, comments green, tags and aliases by kind. */
export function highlightSt(code: string, tags: IoTag[]): ReactNode[] {
  const known = new Map(tags.map((t) => [t.name.toLowerCase(), t]))
  const out: ReactNode[] = []
  let last = 0
  let k = 0
  for (const m of code.matchAll(TOKEN)) {
    const at = m.index ?? 0
    if (at > last) out.push(code.slice(last, at))
    const text = m[0]
    let cls = ''
    if (m[1] || m[2]) cls = 'st-c'
    else if (m[3] || m[6]) cls = 'st-n'
    else if (m[4]) cls = 'st-a'
    else if (KEYWORDS.has(text.toUpperCase())) cls = 'st-k'
    else if (PARAMS.has(text.toUpperCase()) && /^\s*:=/.test(code.slice(at + text.length))) cls = 'st-p'
    else {
      const tag = known.get(text.split('.')[0].toLowerCase())
      cls = tag ? (tag.type === 'TIMER' || tag.type === 'COUNTER' ? 'st-f' : 'st-t') : 'st-u'
    }
    out.push(
      <span key={k++} className={cls}>
        {text}
      </span>,
    )
    last = at + text.length
  }
  if (last < code.length) out.push(code.slice(last))
  // A trailing newline needs something after it, or the overlay is a line short.
  out.push('\n')
  return out
}

