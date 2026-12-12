import type { Element, Program, TagValues } from './types'

/**
 * Power flow recorded during a scan, keyed by element path.
 *
 * Paths look like "0.2" (rung 0, element 2) or "0.1.b1.0" (rung 0,
 * element 1 is a branch, path 1 of that branch, element 0). The value is
 * whether power came OUT of that element, which is what the editor
 * highlights.
 */
export type PowerTrace = Record<string, boolean>

export interface ScanResult {
  tags: TagValues
  trace: PowerTrace
}

/**
 * Run one controller scan.
 *
 * 1. Read inputs: the given input values are copied over the tag values.
 * 2. Solve logic: rungs run top to bottom, each left to right. A rung sees
 *    any tag written by a rung above it in the same scan.
 * 3. Write outputs: the returned tags are what the machine reads.
 *
 * Neither argument is modified.
 */
export function scan(program: Program, tags: TagValues, inputs: TagValues = {}): ScanResult {
  const state: TagValues = { ...tags, ...inputs }
  const trace: PowerTrace = {}

  program.rungs.forEach((rung, r) => {
    solveSeries(rung.elements, true, String(r), state, trace)
  })

  return { tags: state, trace }
}

/** Solve a series of elements and return the power leaving the last one. */
function solveSeries(
  elements: Element[],
  powerIn: boolean,
  path: string,
  state: TagValues,
  trace: PowerTrace,
): boolean {
  let power = powerIn
  elements.forEach((element, i) => {
    power = solveElement(element, power, `${path}.${i}`, state, trace)
  })
  return power
}

function solveElement(
  element: Element,
  powerIn: boolean,
  path: string,
  state: TagValues,
  trace: PowerTrace,
): boolean {
  let powerOut: boolean

  if (element.kind === 'branch') {
    // Every path gets the same power in, and every path is solved (outputs
    // on a dead path still need to be written false).
    let any = false
    element.paths.forEach((p, b) => {
      if (solveSeries(p, powerIn, `${path}.b${b}`, state, trace)) any = true
    })
    powerOut = any
  } else {
    const value = state[element.tag] ?? false
    switch (element.op) {
      case 'XIC':
        powerOut = powerIn && value
        break
      case 'XIO':
        powerOut = powerIn && !value
        break
      case 'OTE':
        state[element.tag] = powerIn
        powerOut = powerIn
        break
      case 'OTL':
        if (powerIn) state[element.tag] = true
        powerOut = powerIn
        break
      case 'OTU':
        if (powerIn) state[element.tag] = false
        powerOut = powerIn
        break
    }
  }

  trace[path] = powerOut
  return powerOut
}
