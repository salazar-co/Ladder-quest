import type { Branch, Element, Instruction, Program } from '../engine'

/**
 * Addresses and immutable edit operations for the ladder editor.
 *
 * A series is the list of elements on a rung, or on one path of a branch.
 * It is found by its rung plus the branch steps taken to reach it.
 */

export interface BranchStep {
  /** Index of the branch element in the enclosing series. */
  el: number
  /** Which path of that branch. */
  path: number
}

export interface SeriesAddr {
  rung: number
  steps: BranchStep[]
}

export interface ElementAddr extends SeriesAddr {
  index: number
}

export function getSeries(program: Program, addr: SeriesAddr): Element[] {
  let series = program.rungs[addr.rung].elements
  for (const step of addr.steps) {
    const el = series[step.el]
    if (el?.kind !== 'branch') throw new Error('Address does not point at a branch')
    series = el.paths[step.path]
  }
  return series
}

export function getElement(program: Program, addr: ElementAddr): Element | undefined {
  return getSeries(program, addr)[addr.index]
}

/** Key used by the scan engine's power trace for this element. */
export function traceKey(addr: ElementAddr): string {
  let key = String(addr.rung)
  for (const step of addr.steps) key += `.${step.el}.b${step.path}`
  return `${key}.${addr.index}`
}

export function sameElement(a: ElementAddr | null, b: ElementAddr | null): boolean {
  return !!a && !!b && traceKey(a) === traceKey(b)
}

function updateSeries(program: Program, addr: SeriesAddr, fn: (series: Element[]) => Element[]): Program {
  const rec = (series: Element[], steps: BranchStep[]): Element[] => {
    if (steps.length === 0) return fn(series)
    const [step, ...rest] = steps
    return series.map((el, i) => {
      if (i !== step.el) return el
      if (el.kind !== 'branch') throw new Error('Address does not point at a branch')
      return { ...el, paths: el.paths.map((p, j) => (j === step.path ? rec(p, rest) : p)) }
    })
  }
  return {
    ...program,
    rungs: program.rungs.map((r, i) => (i === addr.rung ? { ...r, elements: rec(r.elements, addr.steps) } : r)),
  }
}

export function insertElement(program: Program, addr: SeriesAddr, index: number, element: Element): Program {
  return updateSeries(program, addr, (s) => [...s.slice(0, index), element, ...s.slice(index)])
}

export function replaceElement(program: Program, addr: ElementAddr, element: Element): Program {
  return updateSeries(program, addr, (s) => s.map((el, i) => (i === addr.index ? element : el)))
}

export function setTag(program: Program, addr: ElementAddr, tag: string): Program {
  const el = getElement(program, addr)
  if (el?.kind !== 'instruction') return program
  return replaceElement(program, addr, { ...el, tag } satisfies Instruction)
}

/**
 * Remove an element. If that empties a branch path, the path goes too, and
 * a branch left with a single path is replaced by that path's elements.
 */
export function removeElement(program: Program, addr: ElementAddr): Program {
  const next = updateSeries(program, addr, (s) => s.filter((_, i) => i !== addr.index))
  if (addr.steps.length > 0 && getSeries(next, addr).length === 0) {
    const parent: SeriesAddr = { rung: addr.rung, steps: addr.steps.slice(0, -1) }
    const last = addr.steps.at(-1)!
    return removeBranchPath(next, { ...parent, index: last.el }, last.path)
  }
  return next
}

/** Put a parallel branch around an element, with a new empty path under it. */
export function wrapInBranch(program: Program, addr: ElementAddr): Program {
  const el = getElement(program, addr)
  if (!el) return program
  const branch: Branch = { kind: 'branch', paths: [[el], []] }
  return replaceElement(program, addr, branch)
}

export function addBranchPath(program: Program, addr: ElementAddr): Program {
  const el = getElement(program, addr)
  if (el?.kind !== 'branch') return program
  return replaceElement(program, addr, { ...el, paths: [...el.paths, []] })
}

export function removeBranchPath(program: Program, addr: ElementAddr, path: number): Program {
  const el = getElement(program, addr)
  if (el?.kind !== 'branch') return program
  const paths = el.paths.filter((_, j) => j !== path)
  if (paths.length > 1) return replaceElement(program, addr, { ...el, paths })
  // One path left: unwrap the branch into the enclosing series.
  const keep = paths[0] ?? []
  return updateSeries(program, addr, (s) => [...s.slice(0, addr.index), ...keep, ...s.slice(addr.index + 1)])
}

export function addRung(program: Program, index = program.rungs.length): Program {
  const rungs = [...program.rungs]
  rungs.splice(index, 0, { elements: [] })
  return { ...program, rungs }
}

export function removeRung(program: Program, index: number): Program {
  return { ...program, rungs: program.rungs.filter((_, i) => i !== index) }
}

export function setPreset(program: Program, addr: ElementAddr, preset: number | undefined): Program {
  const el = getElement(program, addr)
  if (el?.kind !== 'instruction') return program
  return replaceElement(program, addr, { ...el, preset } satisfies Instruction)
}

export function setOperand(program: Program, addr: ElementAddr, index: number, value: string): Program {
  const el = getElement(program, addr)
  if (el?.kind !== 'instruction') return program
  const operands = [...(el.operands ?? [])]
  while (operands.length <= index) operands.push('')
  operands[index] = value
  return replaceElement(program, addr, { ...el, operands } satisfies Instruction)
}

export function setRungComment(program: Program, index: number, comment: string): Program {
  return {
    ...program,
    rungs: program.rungs.map((r, i) => (i === index ? { ...r, comment: comment.trim() ? comment : undefined } : r)),
  }
}

export function replaceRungElements(program: Program, index: number, elements: Element[]): Program {
  return { ...program, rungs: program.rungs.map((r, i) => (i === index ? { ...r, elements } : r)) }
}
