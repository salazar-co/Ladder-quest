import { useEffect, useMemo, useRef, useState } from 'react'
import { SCAN_TIME_MS, type TagValues } from '../engine'
import { inputsFrom, type ControlState, type PlantState } from '../game/io'
import { runSt, tryCompile } from './st'
import type { StWorkbenchProps } from './StWorkbench'

/** The controller behind a structured text editor: compile, scan loop, controls. */
export function useStBench({ tags, code, plant, initial }: StWorkbenchProps) {
  const [values, setValues] = useState<TagValues>(() => ({ ...initial }))
  const [machine, setMachine] = useState<PlantState>(plant?.initial ?? {})
  const [running, setRunning] = useState(false)
  const [controls, setControls] = useState<ControlState>({ held: new Set(), switches: {} })

  const compiled = useMemo(() => tryCompile(code, tags), [code, tags])
  const inputs = useMemo(() => inputsFrom(tags, controls), [tags, controls])
  const isRunning = running && !!compiled.program

  const live = useRef({ compiled, inputs, values, machine })
  useEffect(() => {
    live.current = { compiled, inputs, values, machine }
  }, [compiled, inputs, values, machine])

  const doScan = () => {
    const { compiled, inputs, values, machine } = live.current
    if (!compiled.program) return
    const sensors = plant?.sensors(machine) ?? {}
    const next = runSt(compiled.program, tags, values, { ...inputs, ...sensors }, SCAN_TIME_MS)
    const nextMachine = plant ? plant.step(machine, next, SCAN_TIME_MS) : machine
    live.current.values = next
    live.current.machine = nextMachine
    setValues(next)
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
    setMachine(plant?.initial ?? {})
  }
  const press = (name: string, down: boolean) =>
    setControls((prev) => {
      const held = new Set(prev.held)
      if (down) held.add(name)
      else held.delete(name)
      return { ...prev, held }
    })
  const flip = (name: string, on: boolean | number) => setControls((prev) => ({ ...prev, switches: { ...prev.switches, [name]: on } }))

  return { values, machine, controls, compiled, isRunning, setRunning, doScan, reset, press, flip }
}
