import {
  NUMERIC_MEMBERS,
  NUMERIC_TYPES,
  OPERANDS,
  OUTPUT_OPS,
  PRESET_OPS,
  STATUS_BITS,
  isLiteral,
  type Element,
  type Instruction,
  type Program,
  type TagDefinition,
} from './types'

export interface ValidationProblem {
  /** Zero-based rung index. */
  rung: number
  message: string
}

/**
 * Check a program for mistakes that stop it from running sensibly.
 * Messages are written for beginners and use rung numbers starting at 0,
 * like a real ladder editor.
 */
export function validate(program: Program, tags: TagDefinition[]): ValidationProblem[] {
  const known = new Map(tags.map((t) => [t.name, t]))
  const problems: ValidationProblem[] = []

  program.rungs.forEach((rung, r) => {
    const add = (message: string) => problems.push({ rung: r, message })

    if (rung.elements.length === 0) {
      add(`Rung ${r} is empty. Add at least one instruction, or delete the rung.`)
      return
    }

    walk(rung.elements, (el) => {
      if (el.kind === 'branch') {
        if (el.paths.length < 2) add(`Rung ${r} has a branch with only one path. A branch needs two or more.`)
        if (el.paths.some((p) => p.length === 0)) add(`Rung ${r} has an empty branch path. Put an instruction on it or remove it.`)
        return
      }
      const problem = checkInstruction(el, known)
      if (problem) add(`Rung ${r}: ${problem}`)
    })

    const last = rung.elements.at(-1)!
    const endsWithOutput =
      last.kind === 'instruction'
        ? OUTPUT_OPS.has(last.op)
        : last.paths.every((p) => {
            const end = p.at(-1)
            return end?.kind === 'instruction' && OUTPUT_OPS.has(end.op)
          })
    if (!endsWithOutput) {
      add(
        `Rung ${r} doesn't end with an output, so it can't change anything. Finish it with an output such as Turn on (OTE), Latch on (OTL) or a timer.`,
      )
    }
  })

  return problems
}

/** Tags an instruction may use, with the reason shown when the tag is wrong. */
function checkInstruction(el: Instruction, known: Map<string, TagDefinition>): string | null {
  const specs = OPERANDS[el.op]
  if (specs) return checkOperands(el, specs, known)
  if (!el.tag) return `an ${el.op} instruction has no tag. Pick which tag it should use.`

  const [base, member] = splitTag(el.tag, known)
  const def = known.get(base)
  if (!def) return `"${el.tag}" isn't a tag in this level. Check the spelling or pick one from the tag list.`

  switch (el.op) {
    case 'XIC':
    case 'XIO':
      if (def.type === 'BOOL' && !member) return null
      if (def.type !== 'BOOL' && member && (STATUS_BITS[def.type] ?? []).includes(member)) return null
      if (def.type === 'BOOL') return `"${el.tag}" isn't a bit you can check.`
      if (NUMERIC_TYPES.has(def.type)) return `${el.op} checks ON/OFF bits, but ${el.tag} is a number. Use a compare like “Is A bigger?” (GRT) instead.`
      return `${el.op} can't check a whole ${def.type.toLowerCase()}. Pick one of its bits, like ${base}.DN.`
    case 'OTE':
    case 'OTL':
    case 'OTU':
      return def.type === 'BOOL' && !member ? null : `${el.op} needs an ON/OFF (BOOL) tag, not "${el.tag}".`
    case 'TON':
    case 'TOF':
      if (def.type !== 'TIMER' || member) return `${el.op} needs a TIMER tag, not "${el.tag}".`
      break
    case 'CTU':
      if (def.type !== 'COUNTER' || member) return `CTU needs a COUNTER tag, not "${el.tag}".`
      break
    case 'RES':
      return (def.type === 'TIMER' || def.type === 'COUNTER') && !member ? null : `RES needs a timer or counter tag, not "${el.tag}".`
  }
  if (PRESET_OPS.has(el.op) && !(el.preset && el.preset > 0)) {
    return el.op === 'CTU'
      ? `the counter ${el.tag} needs a preset: how many counts until it's done?`
      : `the timer ${el.tag} needs a preset: how long should it time?`
  }
  return null
}

function checkOperands(el: Instruction, specs: { label: string; dest?: boolean }[], known: Map<string, TagDefinition>): string | null {
  const ops = el.operands ?? []
  for (let i = 0; i < specs.length; i++) {
    const spec = specs[i]
    const operand = (ops[i] ?? '').trim()
    if (!operand) return `${el.op} is missing its ${spec.label} value.`
    if (isLiteral(operand)) {
      if (spec.dest) return `${el.op}'s ${spec.label} must be a tag to store the result in, not the number ${operand}.`
      continue
    }
    const [base, member] = splitTag(operand, known)
    const def = known.get(base)
    if (!def) return `"${operand}" isn't a tag in this level. Check the spelling or pick one from the list.`
    if (spec.dest) {
      if (!NUMERIC_TYPES.has(def.type) || member) return `${el.op}'s ${spec.label} must be a number tag (DINT or REAL), not "${operand}".`
      continue
    }
    const ok = member ? (NUMERIC_MEMBERS[def.type] ?? []).includes(member) : NUMERIC_TYPES.has(def.type)
    if (!ok) return `${el.op} works with numbers, but "${operand}" isn't one. Try a DINT or REAL tag, or a timer's .ACC.`
  }
  return null
}

/**
 * "Fan_Delay.DN" is the DN member of Fan_Delay. A tag whose own name has a dot,
 * like a network device's "Pump_Drive:O.Start", is matched whole first.
 */
function splitTag(name: string, known: Map<string, TagDefinition>): [string, string | undefined] {
  if (known.has(name)) return [name, undefined]
  const dot = name.lastIndexOf('.')
  return dot < 0 ? [name, undefined] : [name.slice(0, dot), name.slice(dot + 1)]
}

function walk(elements: Element[], visit: (el: Element) => void) {
  for (const el of elements) {
    visit(el)
    if (el.kind === 'branch') el.paths.forEach((p) => walk(p, visit))
  }
}
