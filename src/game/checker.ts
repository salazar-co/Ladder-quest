import { SCAN_TIME_MS, scan, validate, type Program, type TagValues } from '../engine'
import { inputsFrom, integerTags, type ControlState, type IoTag, type Plant } from './io'

/**
 * One step of a level test: change the controls, let the program run for a
 * few scans, then check outputs. `fail` explains a failure in machine terms.
 */
export interface TestStep {
  press?: string[]
  release?: string[]
  /** Set switch positions and dial values. */
  set?: TagValues
  /** Scans (100 ms each) to run after the change. Default 3. */
  scans?: number
  expect: TagValues
  /** Numeric tags that must be within [min, max]. */
  range?: Record<string, [number, number]>
  fail: string
}

export interface LevelTest {
  name: string
  steps: TestStep[]
}

export interface TestResult {
  name: string
  passed: boolean
  /** Why it failed, for the first failing step. */
  message?: string
}

export interface CheckResult {
  passed: boolean
  /** Problems that stop the program running at all. */
  problems: string[]
  results: TestResult[]
}

export interface CheckOptions {
  plant?: Plant
  /** Tag values at power-up, e.g. a recipe target. */
  initial?: TagValues
}

export function checkProgram(program: Program, tags: IoTag[], tests: LevelTest[], options: CheckOptions | Plant = {}): CheckResult {
  // Older callers pass the plant directly.
  const opts: CheckOptions = 'step' in options ? { plant: options as Plant } : (options as CheckOptions)
  const problems = validate(program, tags).map((p) => p.message)
  if (problems.length > 0) return { passed: false, problems, results: [] }

  const ints = integerTags(tags)
  return checkRunner((values, inputs) => scan(program, values, inputs, SCAN_TIME_MS, ints).tags, tags, tests, opts)
}

/** One controller scan: old tag values + input image in, new tag values out. */
export type ScanRunner = (values: TagValues, inputs: TagValues) => TagValues

/** Runs level tests against any kind of program (ladder, structured text). */
export function checkRunner(run: ScanRunner, tags: IoTag[], tests: LevelTest[], opts: CheckOptions = {}): CheckResult {
  const results = tests.map((test) => runTest(run, tags, test, opts))
  return { passed: results.every((r) => r.passed), problems: [], results }
}

function runTest(run: ScanRunner, tags: IoTag[], test: LevelTest, { plant, initial }: CheckOptions): TestResult {
  // Every test starts from power-up: all tags off, no buttons held.
  let values: TagValues = { ...initial }
  const held = new Set<string>()
  let switches: TagValues = {}
  let machine = plant?.initial ?? {}

  for (const step of test.steps) {
    step.press?.forEach((t) => held.add(t))
    step.release?.forEach((t) => held.delete(t))
    if (step.set) switches = { ...switches, ...step.set }

    const controls: ControlState = { held, switches }
    for (let i = 0; i < (step.scans ?? 3); i++) {
      const inputs = { ...inputsFrom(tags, controls), ...(plant?.sensors(machine) ?? {}) }
      values = run(values, inputs)
      if (plant) machine = plant.step(machine, values, SCAN_TIME_MS)
    }

    for (const [tag, want] of Object.entries(step.expect)) {
      const ok =
        typeof want === 'boolean'
          ? Boolean(values[tag]) === want
          : Math.abs(Number(values[tag] ?? 0) - want) <= Math.max(0.01, Math.abs(want) * 0.005)
      if (!ok) return { name: test.name, passed: false, message: step.fail }
    }
    for (const [tag, [min, max]] of Object.entries(step.range ?? {})) {
      const v = Number(values[tag] ?? 0)
      if (v < min || v > max) return { name: test.name, passed: false, message: step.fail }
    }
  }
  return { name: test.name, passed: true }
}
