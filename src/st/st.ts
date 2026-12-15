/**
 * A small structured text (IEC 61131-3 ST) interpreter for the Advanced track.
 *
 * Supports: assignments, IF / ELSIF / ELSE, CASE, arithmetic (+ - * / MOD),
 * compares (= <> < > <= >=), AND / OR / XOR / NOT, TRUE / FALSE, numbers,
 * time literals (T#5s, T#500ms), comments, tag members (Timer.DN), and timer
 * and counter calls: My_Timer(IN := cond, PT := T#5s); My_Count(CU := x, PV := 6, R := y);
 */
import { aliasMap } from '../editor/ioMap'
import type { TagValues } from '../engine'
import type { IoTag } from '../game/io'

export class StError extends Error {
  readonly line: number
  constructor(message: string, line: number) {
    super(`Line ${line}: ${message}`)
    this.line = line
  }
}

/* --------------------------------- tokens --------------------------------- */

type TokKind = 'num' | 'id' | 'kw' | 'op' | 'eof'
interface Tok {
  kind: TokKind
  text: string
  value?: number
  line: number
}

const KEYWORDS = new Set([
  'IF', 'THEN', 'ELSIF', 'ELSE', 'END_IF', 'CASE', 'OF', 'END_CASE', 'AND', 'OR', 'XOR', 'NOT', 'MOD', 'TRUE', 'FALSE',
])
const OPS = [':=', '<>', '<=', '>=', '..', '=', '<', '>', '+', '-', '*', '/', '(', ')', ';', ',', ':', '&']

function lex(src: string): Tok[] {
  const toks: Tok[] = []
  let i = 0
  let line = 1
  while (i < src.length) {
    const c = src[i]
    if (c === '\n') {
      line++
      i++
    } else if (/\s/.test(c)) {
      i++
    } else if (src.startsWith('(*', i)) {
      const end = src.indexOf('*)', i + 2)
      if (end < 0) throw new StError('this comment never ends. Close it with *)', line)
      line += (src.slice(i, end).match(/\n/g) ?? []).length
      i = end + 2
    } else if (src.startsWith('//', i)) {
      while (i < src.length && src[i] !== '\n') i++
    } else if (/T#/i.test(src.slice(i, i + 2))) {
      const m = /^T#(\d+(?:\.\d+)?)(ms|s|m)/i.exec(src.slice(i))
      if (!m) throw new StError('time literals look like T#5s or T#500ms', line)
      const unit = m[2].toLowerCase()
      const ms = Number(m[1]) * (unit === 'ms' ? 1 : unit === 's' ? 1000 : 60000)
      toks.push({ kind: 'num', text: m[0], value: ms, line })
      i += m[0].length
    } else if (/\d/.test(c)) {
      const m = /^\d+(\.\d+)?/.exec(src.slice(i))!
      toks.push({ kind: 'num', text: m[0], value: Number(m[0]), line })
      i += m[0].length
    } else if (/[A-Za-z_]/.test(c)) {
      const m = /^[A-Za-z_]\w*(\.[A-Za-z_]\w*)?/.exec(src.slice(i))!
      const upper = m[0].toUpperCase()
      toks.push(KEYWORDS.has(upper) ? { kind: 'kw', text: upper, line } : { kind: 'id', text: m[0], line })
      i += m[0].length
    } else {
      const op = OPS.find((o) => src.startsWith(o, i))
      if (!op) throw new StError(`I don’t understand “${c}”`, line)
      toks.push({ kind: 'op', text: op, line })
      i += op.length
    }
  }
  toks.push({ kind: 'eof', text: 'end of program', line })
  return toks
}

/* ----------------------------------- AST ---------------------------------- */

export type Expr =
  | { type: 'num'; value: number }
  | { type: 'bool'; value: boolean }
  | { type: 'var'; name: string; line: number }
  | { type: 'unary'; op: 'NOT' | '-'; arg: Expr }
  | { type: 'binary'; op: string; left: Expr; right: Expr }

export type Stmt =
  | { type: 'assign'; target: string; expr: Expr; line: number }
  | { type: 'if'; branches: { cond: Expr; body: Stmt[] }[]; otherwise: Stmt[] }
  | { type: 'case'; expr: Expr; cases: { values: [number, number][]; body: Stmt[] }[]; otherwise: Stmt[] }
  | { type: 'call'; name: string; args: Record<string, Expr>; line: number }

/* --------------------------------- parser --------------------------------- */

function parse(toks: Tok[]): Stmt[] {
  let pos = 0
  const peek = () => toks[pos]
  const next = () => toks[pos++]
  const is = (text: string) => peek().text === text && peek().kind !== 'id' && peek().kind !== 'num'
  const expect = (text: string, why: string) => {
    if (!is(text)) throw new StError(`expected ${text} ${why}, but found “${peek().text}”`, peek().line)
    return next()
  }

  const statements = (...enders: string[]): Stmt[] => {
    const out: Stmt[] = []
    // A number can't start a statement, so it's the next CASE label.
    const atLabel = () => enders.includes('END_CASE') && (peek().kind === 'num' || (is('-') && toks[pos + 1]?.kind === 'num'))
    while (!enders.some(is) && peek().kind !== 'eof' && !atLabel()) {
      if (is(';')) {
        next()
        continue
      }
      out.push(statement())
    }
    return out
  }

  const statement = (): Stmt => {
    const t = peek()
    if (t.kind === 'kw' && t.text === 'IF') return ifStmt()
    if (t.kind === 'kw' && t.text === 'CASE') return caseStmt()
    if (t.kind !== 'id') throw new StError(`a statement can’t start with “${t.text}”`, t.line)
    next()
    if (is(':=')) {
      next()
      const expr = expression()
      expect(';', 'at the end of the statement')
      return { type: 'assign', target: t.text, expr, line: t.line }
    }
    if (is('(')) {
      next()
      const args: Record<string, Expr> = {}
      while (!is(')')) {
        const p = next()
        if (p.kind !== 'id') throw new StError(`expected a parameter name like IN, but found “${p.text}”`, p.line)
        expect(':=', `after ${p.text}`)
        args[p.text.toUpperCase()] = expression()
        if (!is(')')) expect(',', 'between parameters')
      }
      next()
      expect(';', 'at the end of the statement')
      return { type: 'call', name: t.text, args, line: t.line }
    }
    if (is('=')) throw new StError(`use := to assign a value. A single = compares two values`, t.line)
    throw new StError(`expected := after ${t.text}`, t.line)
  }

  const ifStmt = (): Stmt => {
    next()
    const branches = [{ cond: expression(), body: [] as Stmt[] }]
    expect('THEN', 'after the IF condition')
    branches[0].body = statements('ELSIF', 'ELSE', 'END_IF')
    while (is('ELSIF')) {
      next()
      const cond = expression()
      expect('THEN', 'after the ELSIF condition')
      branches.push({ cond, body: statements('ELSIF', 'ELSE', 'END_IF') })
    }
    let otherwise: Stmt[] = []
    if (is('ELSE')) {
      next()
      otherwise = statements('END_IF')
    }
    expect('END_IF', 'to close the IF')
    if (is(';')) next()
    return { type: 'if', branches, otherwise }
  }

  const caseStmt = (): Stmt => {
    next()
    const expr = expression()
    expect('OF', 'after the CASE value')
    const cases: { values: [number, number][]; body: Stmt[] }[] = []
    const isLabel = () => peek().kind === 'num' || (is('-') && toks[pos + 1]?.kind === 'num')
    const label = () => {
      const neg = is('-') ? (next(), -1) : 1
      return neg * next().value!
    }
    while (isLabel()) {
      const values: [number, number][] = []
      do {
        if (is(',')) next()
        const a = label()
        if (is('..')) {
          next()
          values.push([a, label()])
        } else values.push([a, a])
      } while (is(','))
      expect(':', 'after the CASE value')
      cases.push({ values, body: statements('ELSE', 'END_CASE') })
    }
    let otherwise: Stmt[] = []
    if (is('ELSE')) {
      next()
      otherwise = statements('END_CASE')
    }
    expect('END_CASE', 'to close the CASE')
    if (is(';')) next()
    return { type: 'case', expr, cases, otherwise }
  }

  // Precedence, lowest first: OR, XOR, AND, = <>, < > <= >=, + -, * / MOD, unary.
  const levels: string[][] = [['OR'], ['XOR'], ['AND', '&'], ['=', '<>'], ['<', '>', '<=', '>='], ['+', '-'], ['*', '/', 'MOD']]
  const binary = (level: number): Expr => {
    if (level === levels.length) return unary()
    let left = binary(level + 1)
    while (levels[level].some(is)) {
      const op = next().text
      left = { type: 'binary', op: op === '&' ? 'AND' : op, left, right: binary(level + 1) }
    }
    return left
  }
  const unary = (): Expr => {
    if (is('NOT')) {
      next()
      return { type: 'unary', op: 'NOT', arg: unary() }
    }
    if (is('-')) {
      next()
      return { type: 'unary', op: '-', arg: unary() }
    }
    return primary()
  }
  const primary = (): Expr => {
    const t = next()
    if (t.kind === 'num') return { type: 'num', value: t.value! }
    if (t.kind === 'kw' && (t.text === 'TRUE' || t.text === 'FALSE')) return { type: 'bool', value: t.text === 'TRUE' }
    if (t.kind === 'id') return { type: 'var', name: t.text, line: t.line }
    if (t.text === '(') {
      const e = expression()
      expect(')', 'to close the bracket')
      return e
    }
    throw new StError(`expected a value, but found “${t.text}”`, t.line)
  }
  const expression = () => binary(0)

  const program = statements()
  if (peek().kind !== 'eof') throw new StError(`unexpected “${peek().text}”`, peek().line)
  return program
}

/* ------------------------------ compile checks ----------------------------- */

const TIMER_MEMBERS = ['DN', 'TT', 'EN', 'ACC', 'PRE']
const COUNTER_MEMBERS = ['DN', 'CU', 'ACC', 'PRE']
const PARAMS = { TIMER: ['IN', 'PT'], COUNTER: ['CU', 'PV', 'R'] }

export interface StProgram {
  statements: Stmt[]
}

/**
 * Module addresses can be used in place of their alias tags, as in
 * `Motor := Local:1:I.Data.0;`. Swap them for the alias names before lexing.
 */
export function resolveStAddresses(src: string, tags: IoTag[]): string {
  const byAddress = new Map([...aliasMap(tags)].map(([name, addr]) => [addr.toLowerCase(), name]))
  if (byAddress.size === 0) return src
  return src.replace(/Local:\d+:[IO]\.(?:Data\.\d+|Ch\d+Data)\b/gi, (m) => byAddress.get(m.toLowerCase()) ?? m)
}

/** Parses and checks ST code against the level's tags. Throws StError with a line number. */
export function compile(src: string, tags: IoTag[]): StProgram {
  src = resolveStAddresses(src, tags)
  const statements = parse(lex(src))
  const byName = new Map(tags.map((t) => [t.name.toLowerCase(), t]))
  const tagOf = (name: string, line: number) => {
    const [base, member] = name.split('.')
    const tag = byName.get(base.toLowerCase())
    if (!tag) throw new StError(`there’s no tag called ${base}`, line)
    if (member) {
      const members = tag.type === 'TIMER' ? TIMER_MEMBERS : tag.type === 'COUNTER' ? COUNTER_MEMBERS : []
      if (!members.includes(member.toUpperCase())) throw new StError(`${tag.name} has no member .${member}`, line)
    } else if (tag.type === 'TIMER' || tag.type === 'COUNTER') {
      throw new StError(`${tag.name} is a ${tag.type}. Use a member such as ${tag.name}.DN, or call it like ${tag.name}(...)`, line)
    }
    return tag
  }
  const checkExpr = (e: Expr): void => {
    if (e.type === 'var') tagOf(e.name, e.line)
    else if (e.type === 'unary') checkExpr(e.arg)
    else if (e.type === 'binary') {
      checkExpr(e.left)
      checkExpr(e.right)
    }
  }
  const checkStmts = (list: Stmt[]): void => {
    for (const s of list) {
      if (s.type === 'assign') {
        const tag = tagOf(s.target, s.line)
        if (s.target.includes('.')) throw new StError(`${s.target} is set by the ${tag.type.toLowerCase()} itself. You can read it but not assign it`, s.line)
        if (tag.io === 'input') throw new StError(`${tag.name} is an input. The controller reads it from the machine, so the program can’t set it`, s.line)
        checkExpr(s.expr)
      } else if (s.type === 'call') {
        const tag = byName.get(s.name.toLowerCase())
        if (!tag) throw new StError(`there’s no tag called ${s.name}`, s.line)
        if (tag.type !== 'TIMER' && tag.type !== 'COUNTER') throw new StError(`${tag.name} is a ${tag.type}. Only timers and counters can be called`, s.line)
        const allowed = PARAMS[tag.type]
        for (const p of Object.keys(s.args)) {
          if (!allowed.includes(p)) throw new StError(`a ${tag.type.toLowerCase()} takes ${allowed.join(', ')}, not ${p}`, s.line)
          checkExpr(s.args[p])
        }
        const required = tag.type === 'TIMER' ? ['IN', 'PT'] : ['CU', 'PV']
        for (const p of required) if (!(p in s.args)) throw new StError(`${tag.name}(...) needs ${p} := ...`, s.line)
        s.name = tag.name
      } else if (s.type === 'if') {
        s.branches.forEach((b) => {
          checkExpr(b.cond)
          checkStmts(b.body)
        })
        checkStmts(s.otherwise)
      } else {
        checkExpr(s.expr)
        s.cases.forEach((c) => checkStmts(c.body))
        checkStmts(s.otherwise)
      }
    }
  }
  checkStmts(statements)
  // Normalise tag name case so the interpreter can index values directly.
  const fix = (name: string) => {
    const [base, member] = name.split('.')
    const tag = byName.get(base.toLowerCase())!
    return member ? `${tag.name}.${member.toUpperCase()}` : tag.name
  }
  const fixExpr = (e: Expr): void => {
    if (e.type === 'var') e.name = fix(e.name)
    else if (e.type === 'unary') fixExpr(e.arg)
    else if (e.type === 'binary') {
      fixExpr(e.left)
      fixExpr(e.right)
    }
  }
  const fixStmts = (list: Stmt[]): void =>
    list.forEach((s) => {
      if (s.type === 'assign') {
        s.target = fix(s.target)
        fixExpr(s.expr)
      } else if (s.type === 'call') Object.values(s.args).forEach(fixExpr)
      else if (s.type === 'if') {
        s.branches.forEach((b) => (fixExpr(b.cond), fixStmts(b.body)))
        fixStmts(s.otherwise)
      } else {
        fixExpr(s.expr)
        s.cases.forEach((c) => fixStmts(c.body))
        fixStmts(s.otherwise)
      }
    })
  fixStmts(statements)
  return { statements }
}

/* ------------------------------- interpreter ------------------------------- */

type Value = number | boolean

function evaluate(e: Expr, v: TagValues): Value {
  switch (e.type) {
    case 'num':
    case 'bool':
      return e.value
    case 'var':
      return v[e.name] ?? (e.name.includes('.') && /\.(DN|TT|EN|CU)$/.test(e.name) ? false : 0)
    case 'unary': {
      const a = evaluate(e.arg, v)
      return e.op === 'NOT' ? !a : -Number(a)
    }
    case 'binary': {
      const a = evaluate(e.left, v)
      const b = evaluate(e.right, v)
      const x = Number(a)
      const y = Number(b)
      switch (e.op) {
        case 'OR':
          return Boolean(a) || Boolean(b)
        case 'XOR':
          return Boolean(a) !== Boolean(b)
        case 'AND':
          return Boolean(a) && Boolean(b)
        case '=':
          return x === y
        case '<>':
          return x !== y
        case '<':
          return x < y
        case '>':
          return x > y
        case '<=':
          return x <= y
        case '>=':
          return x >= y
        case '+':
          return x + y
        case '-':
          return x - y
        case '*':
          return x * y
        case '/':
          return y === 0 ? 0 : x / y
        case 'MOD':
          return y === 0 ? 0 : x % y
      }
      return 0
    }
  }
}

/**
 * One scan of an ST program: inputs are copied in, statements run top to
 * bottom, and the resulting tags are returned.
 */
export function runSt(program: StProgram, tags: IoTag[], values: TagValues, inputs: TagValues, dt: number): TagValues {
  const v: TagValues = { ...values, ...inputs }
  const types = new Map(tags.map((t) => [t.name, t.type]))

  const exec = (list: Stmt[]): void => {
    for (const s of list) {
      if (s.type === 'assign') {
        const val = evaluate(s.expr, v)
        const type = types.get(s.target)
        v[s.target] = type === 'BOOL' ? Boolean(val) : type === 'DINT' ? Math.round(Number(val)) : Number(val)
      } else if (s.type === 'if') {
        const hit = s.branches.find((b) => Boolean(evaluate(b.cond, v)))
        exec(hit ? hit.body : s.otherwise)
      } else if (s.type === 'case') {
        const x = Number(evaluate(s.expr, v))
        const hit = s.cases.find((c) => c.values.some(([a, b]) => x >= a && x <= b))
        exec(hit ? hit.body : s.otherwise)
      } else {
        const n = s.name
        const arg = (p: string) => (s.args[p] ? evaluate(s.args[p], v) : false)
        if (types.get(n) === 'TIMER') {
          const pre = Number(arg('PT'))
          v[`${n}.PRE`] = pre
          if (arg('IN')) {
            const acc = Math.min(pre, Number(v[`${n}.ACC`] ?? 0) + dt)
            v[`${n}.ACC`] = acc
            v[`${n}.EN`] = true
            v[`${n}.DN`] = acc >= pre
            v[`${n}.TT`] = acc < pre
          } else {
            Object.assign(v, { [`${n}.ACC`]: 0, [`${n}.EN`]: false, [`${n}.DN`]: false, [`${n}.TT`]: false })
          }
        } else {
          const cu = Boolean(arg('CU'))
          let acc = Number(v[`${n}.ACC`] ?? 0)
          if (cu && !v[`${n}.CU`]) acc++
          if (arg('R')) acc = 0
          const pre = Number(arg('PV'))
          Object.assign(v, { [`${n}.ACC`]: acc, [`${n}.CU`]: cu, [`${n}.PRE`]: pre, [`${n}.DN`]: acc >= pre })
        }
      }
    }
  }
  exec(program.statements)
  return v
}

/** Compiles, or returns the error message. */
export function tryCompile(src: string, tags: IoTag[]): { program?: StProgram; error?: string; line?: number } {
  try {
    return { program: compile(src, tags) }
  } catch (e) {
    if (e instanceof StError) return { error: e.message, line: e.line }
    throw e
  }
}
