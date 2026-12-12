import { bit, type Element, type Instruction, type Program, type TagValues } from './types'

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

/** Default time one scan represents, in milliseconds. */
export const SCAN_TIME_MS = 100

/**
 * Run one controller scan.
 *
 * 1. Read inputs: the given input values are copied over the tag values.
 * 2. Solve logic: rungs run top to bottom, each left to right. A rung sees
 *    any tag written by a rung above it in the same scan.
 * 3. Write outputs: the returned tags are what the machine reads.
 *
 * Timers advance by `dt` milliseconds per scan. None of the arguments are
 * modified.
 */
export function scan(program: Program, tags: TagValues, inputs: TagValues = {}, dt = SCAN_TIME_MS): ScanResult {
  const state: TagValues = { ...tags, ...inputs }
  const trace: PowerTrace = {}
  const ctx: Ctx = { state, trace, dt }

  program.rungs.forEach((rung, r) => {
    solveSeries(rung.elements, true, String(r), ctx)
  })

  return { tags: state, trace }
}

/** Solve a series of elements and return the power leaving the last one. */
interface Ctx {
  state: TagValues
  trace: PowerTrace
  dt: number
}

function solveSeries(elements: Element[], powerIn: boolean, path: string, ctx: Ctx): boolean {
  let power = powerIn
  elements.forEach((element, i) => {
    power = solveElement(element, power, `${path}.${i}`, ctx)
  })
  return power
}

function solveElement(element: Element, powerIn: boolean, path: string, ctx: Ctx): boolean {
  const { state, trace } = ctx
  let powerOut: boolean

  if (element.kind === 'branch') {
    // Every path gets the same power in, and every path is solved (outputs
    // on a dead path still need to be written false).
    let any = false
    element.paths.forEach((p, b) => {
      if (solveSeries(p, powerIn, `${path}.b${b}`, ctx)) any = true
    })
    powerOut = any
  } else {
    const value = bit(state, element.tag)
    powerOut = powerIn
    switch (element.op) {
      case 'XIC':
        powerOut = powerIn && value
        break
      case 'XIO':
        powerOut = powerIn && !value
        break
      case 'OTE':
        state[element.tag] = powerIn
        break
      case 'OTL':
        if (powerIn) state[element.tag] = true
        break
      case 'OTU':
        if (powerIn) state[element.tag] = false
        break
      case 'TON':
        timerOn(element, powerIn, ctx)
        break
      case 'TOF':
        timerOff(element, powerIn, ctx)
        break
      case 'CTU':
        countUp(element, powerIn, ctx)
        break
      case 'RES':
        if (powerIn) reset(element.tag, state)
        break
    }
  }

  trace[path] = powerOut
  return powerOut
}

/*
 * Timers and counters follow the usual controller behaviour:
 *
 * TON: while the rung is true, ACC counts up to PRE; DN turns on when it
 *      gets there. When the rung goes false, everything resets.
 * TOF: while the rung is true, DN is on and ACC is 0. When the rung goes
 *      false, ACC counts up and DN turns off when it reaches PRE.
 * CTU: each false-to-true change of the rung adds 1 to ACC. DN is on while
 *      ACC >= PRE. Only RES clears it.
 */

function timerOn(ins: Instruction, powerIn: boolean, { state, dt }: Ctx) {
  const t = ins.tag
  const pre = ins.preset ?? 0
  state[`${t}.PRE`] = pre
  if (!powerIn) {
    state[`${t}.EN`] = false
    state[`${t}.TT`] = false
    state[`${t}.DN`] = false
    state[`${t}.ACC`] = 0
    return
  }
  const acc = Math.min(pre, Number(state[`${t}.ACC`] ?? 0) + dt)
  state[`${t}.EN`] = true
  state[`${t}.ACC`] = acc
  state[`${t}.DN`] = acc >= pre
  state[`${t}.TT`] = acc < pre
}

function timerOff(ins: Instruction, powerIn: boolean, { state, dt }: Ctx) {
  const t = ins.tag
  const pre = ins.preset ?? 0
  state[`${t}.PRE`] = pre
  if (powerIn) {
    state[`${t}.EN`] = true
    state[`${t}.TT`] = false
    state[`${t}.DN`] = true
    state[`${t}.ACC`] = 0
    return
  }
  state[`${t}.EN`] = false
  if (!bit(state, `${t}.DN`)) {
    state[`${t}.TT`] = false
    state[`${t}.DN`] = false
    state[`${t}.ACC`] = Number(state[`${t}.ACC`] ?? 0)
    return
  }
  const acc = Math.min(pre, Number(state[`${t}.ACC`] ?? 0) + dt)
  state[`${t}.ACC`] = acc
  state[`${t}.DN`] = acc < pre
  state[`${t}.TT`] = acc < pre
}

function countUp(ins: Instruction, powerIn: boolean, { state }: Ctx) {
  const c = ins.tag
  const pre = ins.preset ?? 0
  state[`${c}.PRE`] = pre
  let acc = Number(state[`${c}.ACC`] ?? 0)
  if (powerIn && !bit(state, `${c}.CU`)) acc += 1
  state[`${c}.ACC`] = acc
  state[`${c}.CU`] = powerIn
  state[`${c}.DN`] = acc >= pre
}

function reset(tag: string, state: TagValues) {
  state[`${tag}.ACC`] = 0
  for (const b of ['EN', 'TT', 'DN', 'CU']) {
    if (`${tag}.${b}` in state) state[`${tag}.${b}`] = false
  }
}
