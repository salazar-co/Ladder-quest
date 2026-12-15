import { FRIENDLY_NAMES, OPERANDS, PRESET_OPS, type Element, type Instruction, type Op } from '../engine'

/**
 * Rung text, the way Logix-style editors show a rung when you double-click
 * its number: `XIC(Start)[XIO(Stop),XIC(Run)]OTE(Motor);`.
 *
 * Timers and counters are written with their preset and accumulator,
 * `TON(Fan_Delay,5000,0)`. A missing tag or operand is written as `?`.
 *
 * The parser also takes the older space-separated form typed into the rung
 * editor, `XIC Start BST XIC A NXB XIC B BND OTE Motor`.
 */

const OPS = new Set(Object.keys(FRIENDLY_NAMES) as Op[])

export class RungTextError extends Error {}

const operandText = (s: string | undefined) => (s && s.trim() ? s.trim() : '?')

function instructionText(ins: Instruction): string {
  const specs = OPERANDS[ins.op]
  if (specs) return `${ins.op}(${specs.map((_, i) => operandText(ins.operands?.[i])).join(',')})`
  if (PRESET_OPS.has(ins.op)) return `${ins.op}(${operandText(ins.tag)},${ins.preset ?? '?'},0)`
  return `${ins.op}(${operandText(ins.tag)})`
}

function seriesText(elements: Element[]): string {
  return elements
    .map((el) => (el.kind === 'branch' ? `[${el.paths.map(seriesText).join(',')}]` : instructionText(el)))
    .join('')
}

/** A rung as text. An empty rung is just `;`. */
export function rungToText(elements: Element[]): string {
  return `${seriesText(elements)};`
}

type Token = { t: 'word' | 'sym'; v: string }

function tokenize(text: string): Token[] {
  const tokens: Token[] = []
  const re = /\s*(?:([[\](),;])|([^\s[\](),;]+))/y
  let m: RegExpExecArray | null
  let pos = 0
  while (pos < text.length) {
    re.lastIndex = pos
    m = re.exec(text)
    if (!m || m[0].length === 0) break
    pos = re.lastIndex
    if (m[1]) tokens.push({ t: 'sym', v: m[1] })
    else if (m[2]) tokens.push({ t: 'word', v: m[2] })
  }
  return tokens
}

const isNumber = (s: string) => s !== '' && !Number.isNaN(Number(s))
const blank = (s: string) => (s === '?' ? '' : s)
const KEYWORDS = new Set(['BST', 'NXB', 'BND'])

/** Parse rung text into rung elements. Throws RungTextError with a plain-language message. */
export function parseRung(text: string): Element[] {
  const tokens = tokenize(text)
  let i = 0
  const peek = () => tokens[i]
  const isSym = (v: string) => peek()?.t === 'sym' && peek()!.v === v
  const isWord = (v: string) => peek()?.t === 'word' && peek()!.v.toUpperCase() === v

  const series = (inside: 'top' | 'bracket' | 'bst'): Element[] => {
    const out: Element[] = []
    for (;;) {
      const tok = peek()
      if (!tok) return out
      if (tok.t === 'sym' && (tok.v === ';' || tok.v === ']' || tok.v === ',')) return out
      if (tok.t === 'word' && (tok.v.toUpperCase() === 'NXB' || tok.v.toUpperCase() === 'BND')) return out
      if (inside === 'top' && tok.t === 'sym' && tok.v === ')') throw new RungTextError('There is a “)” with no “(” before it.')
      out.push(element())
    }
  }

  const branchPaths = (open: string, next: () => boolean, close: () => boolean, closeName: string): Element => {
    i++ // opener
    const paths: Element[][] = [series(open === '[' ? 'bracket' : 'bst')]
    while (next()) {
      i++
      paths.push(series(open === '[' ? 'bracket' : 'bst'))
    }
    if (!close()) throw new RungTextError(`A branch that starts with “${open}” needs a “${closeName}” to end it.`)
    i++
    if (paths.length < 2) throw new RungTextError(`A branch needs at least two paths. Separate them with “${open === '[' ? ',' : 'NXB'}”.`)
    return { kind: 'branch', paths }
  }

  const element = (): Element => {
    if (isSym('[')) return branchPaths('[', () => isSym(','), () => isSym(']'), ']')
    if (isWord('BST')) return branchPaths('BST', () => isWord('NXB'), () => isWord('BND'), 'BND')
    const tok = tokens[i]
    if (tok.t !== 'word') throw new RungTextError(`I didn't expect “${tok.v}” here.`)
    const op = tok.v.toUpperCase() as Op
    if (!OPS.has(op)) throw new RungTextError(`“${tok.v}” isn't an instruction I know.`)
    i++
    const args: string[] = []
    if (isSym('(')) {
      i++
      let current = ''
      for (;;) {
        const t = peek()
        if (!t) throw new RungTextError(`${op}( is missing its closing “)”.`)
        i++
        if (t.t === 'sym' && t.v === ')') break
        if (t.t === 'sym' && t.v === ',') {
          args.push(current)
          current = ''
        } else if (t.t === 'word') current += t.v
        else throw new RungTextError(`I didn't expect “${t.v}” inside ${op}( ).`)
      }
      args.push(current)
    } else {
      // Space-separated form: take arguments until the next instruction.
      const max = OPERANDS[op]?.length ?? (PRESET_OPS.has(op) ? 3 : 1)
      while (args.length < max) {
        const t = peek()
        if (!t || t.t !== 'word' || KEYWORDS.has(t.v.toUpperCase())) break
        if (OPS.has(t.v.toUpperCase() as Op) && args.length > 0) break
        if (PRESET_OPS.has(op) && args.length > 0 && !isNumber(t.v)) break
        args.push(t.v)
        i++
      }
    }
    return makeInstruction(op, args.map((a) => blank(a.trim())))
  }

  const out = series('top')
  if (isSym(';')) i++
  if (i < tokens.length) {
    const t = tokens[i]
    if (t.v === ']' || t.v === ',') throw new RungTextError(`There is a “${t.v}” outside of a branch.`)
    if (t.v.toUpperCase() === 'NXB' || t.v.toUpperCase() === 'BND') throw new RungTextError(`There is a “${t.v}” with no BST before it.`)
    throw new RungTextError('There is more text after the “;” that ends the rung.')
  }
  return out
}

function makeInstruction(op: Op, args: string[]): Instruction {
  const specs = OPERANDS[op]
  if (specs) {
    if (args.length > specs.length)
      throw new RungTextError(`${op} takes ${specs.length} operands (${specs.map((s) => s.label).join(', ')}), not ${args.length}.`)
    const operands = specs.map((_, k) => args[k] ?? '')
    return { kind: 'instruction', op, tag: '', operands }
  }
  if (PRESET_OPS.has(op)) {
    if (args.length > 3) throw new RungTextError(`${op} takes a tag, a preset and an accumulator, like ${op}(My_Timer,5000,0).`)
    const [tag = '', pre = ''] = args
    if (pre !== '' && !(isNumber(pre) && Number(pre) > 0)) throw new RungTextError(`The preset of ${op} must be a number above 0, not “${pre}”.`)
    const ins: Instruction = { kind: 'instruction', op, tag }
    if (pre !== '') ins.preset = Math.round(Number(pre))
    return ins
  }
  if (args.length > 1) throw new RungTextError(`${op} takes one tag, like ${op}(My_Tag).`)
  return { kind: 'instruction', op, tag: args[0] ?? '' }
}
