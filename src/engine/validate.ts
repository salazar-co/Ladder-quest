import { OUTPUT_OPS, type Element, type Program, type TagDefinition } from './types'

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
      if (!el.tag) {
        add(`Rung ${r}: an ${el.op} instruction has no tag. Pick which tag it should use.`)
      } else if (!known.has(el.tag)) {
        add(`Rung ${r}: "${el.tag}" isn't a tag in this level. Check the spelling or pick one from the tag list.`)
      }
    })

    const last = rung.elements.at(-1)!
    const endsWithOutput = last.kind === 'instruction' ? OUTPUT_OPS.has(last.op) : last.paths.every((p) => {
      const end = p.at(-1)
      return end?.kind === 'instruction' && OUTPUT_OPS.has(end.op)
    })
    if (!endsWithOutput) {
      add(`Rung ${r} doesn't end with an output, so it can't change anything. Finish it with Turn on (OTE), Latch on (OTL) or Unlatch (OTU).`)
    }
  })

  return problems
}

function walk(elements: Element[], visit: (el: Element) => void) {
  for (const el of elements) {
    visit(el)
    if (el.kind === 'branch') el.paths.forEach((p) => walk(p, visit))
  }
}
