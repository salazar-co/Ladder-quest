import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { SCAN_TIME_MS, scan, validate, type PowerTrace, type Program, type TagValues } from '../engine'
import { inputsFrom, integerTags, type ControlState, type Device, type IoTag, type Plant, type PlantState } from '../game/io'

export interface WorkbenchProps {
  tags: IoTag[]
  devices: Device[]
  program: Program
  onProgramChange: (program: Program) => void
  /** Extra buttons for the run bar, e.g. "Check my program". */
  actions?: ReactNode
  /** Machine physics, for levels with sensors. */
  plant?: Plant
  /** Tag values at power-up and after Reset. */
  initial?: TagValues
}

/** The simulated controller and machine behind an editor: scan loop, run state, controls. */
export function useBench({ tags, program, plant, initial }: WorkbenchProps) {
  const [values, setValues] = useState<TagValues>(() => ({ ...initial }))
  const [trace, setTrace] = useState<PowerTrace | null>(null)
  const [running, setRunning] = useState(false)
  const [machine, setMachine] = useState<PlantState>(plant?.initial ?? {})
  const [controls, setControls] = useState<ControlState>({ held: new Set(), switches: {} })

  const problems = useMemo(() => validate(program, tags), [program, tags])
  const inputs = useMemo(() => inputsFrom(tags, controls), [tags, controls])
  const ints = useMemo(() => integerTags(tags), [tags])
  const canRun = problems.length === 0
  // An edit that breaks the program stops it.
  const isRunning = running && canRun

  // The scan loop reads the latest state through a ref, so the interval
  // doesn't restart on every change.
  const live = useRef({ program, inputs, values, machine })
  useEffect(() => {
    live.current = { program, inputs, values, machine }
  }, [program, inputs, values, machine])

  const doScan = () => {
    const { program, inputs, values, machine } = live.current
    const sensors = plant?.sensors(machine) ?? {}
    const result = scan(program, values, { ...inputs, ...sensors }, SCAN_TIME_MS, ints)
    const nextMachine = plant ? plant.step(machine, result.tags, SCAN_TIME_MS) : machine
    live.current.values = result.tags
    live.current.machine = nextMachine
    setValues(result.tags)
    setTrace(result.trace)
    setMachine(nextMachine)
  }

  const scanRef = useRef(doScan)
  useEffect(() => {
    scanRef.current = doScan
  })

  useEffect(() => {
    if (!isRunning) return
    const id = setInterval(() => scanRef.current(), SCAN_TIME_MS)
    return () => clearInterval(id)
  }, [isRunning])

  const reset = () => {
    setRunning(false)
    setValues({ ...initial })
    setTrace(null)
    setMachine(plant?.initial ?? {})
  }

  const press = (name: string, down: boolean) =>
    setControls((prev) => {
      const held = new Set(prev.held)
      if (down) held.add(name)
      else held.delete(name)
      return { ...prev, held }
    })

  const flip = (name: string, on: boolean | number) =>
    setControls((prev) => ({ ...prev, switches: { ...prev.switches, [name]: on } }))

  return { values, trace, machine, controls, problems, canRun, isRunning, setRunning, doScan, reset, press, flip }
}

export type Bench = ReturnType<typeof useBench>
