import { scan, validate, type Program, type TagValues } from '../engine'
import { inputsFrom, type ControlState, type IoTag } from './io'

/**
 * One step of a level test: change the controls, let the program run for a
 * few scans, then check outputs. `fail` explains a failure in machine terms.
 */
export interface TestStep {
  press?: string[]
  release?: string[]
  /** Set switch positions. */
  set?: TagValues
  /** Scans to run after the change. Default 3. */
  scans?: number
  expect: TagValues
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

export function checkProgram(program: Program, tags: IoTag[], tests: LevelTest[]): CheckResult {
  const problems = validate(program, tags).map((p) => p.message)
  if (problems.length > 0) return { passed: false, problems, results: [] }

  const results = tests.map((test) => runTest(program, tags, test))
  return { passed: results.every((r) => r.passed), problems: [], results }
}

function runTest(program: Program, tags: IoTag[], test: LevelTest): TestResult {
  // Every test starts from power-up: all tags off, no buttons held.
  let values: TagValues = {}
  const held = new Set<string>()
  let switches: TagValues = {}

  for (const step of test.steps) {
    step.press?.forEach((t) => held.add(t))
    step.release?.forEach((t) => held.delete(t))
    if (step.set) switches = { ...switches, ...step.set }

    const controls: ControlState = { held, switches }
    for (let i = 0; i < (step.scans ?? 3); i++) {
      values = scan(program, values, inputsFrom(tags, controls)).tags
    }

    for (const [tag, want] of Object.entries(step.expect)) {
      if ((values[tag] ?? false) !== want) return { name: test.name, passed: false, message: step.fail }
    }
  }
  return { name: test.name, passed: true }
}
