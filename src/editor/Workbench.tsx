import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { FRIENDLY_NAMES, SCAN_TIME_MS, bit, scan, validate, type Op, type PowerTrace, type Program, type TagValues } from '../engine'
import { inputsFrom, integerTags, type ControlState, type Device, type IoTag, type Plant, type PlantState } from '../game/io'
import { MachineView } from '../game/MachineView'
import { Ladder } from './Ladder'
import { SYMBOLS } from './symbols'
import {
  addBranchPath,
  addRung,
  getElement,
  insertElement,
  removeBranchPath,
  removeElement,
  removeRung,
  setOperand,
  setPreset,
  setTag,
  wrapInBranch,
  type ElementAddr,
} from './model'

const PALETTE: { op: Op; help: string; needs?: 'TIMER' | 'COUNTER' | 'EITHER' | 'NUMBER' }[] = [
  { op: 'XIC', help: 'Passes power when its tag is ON.' },
  { op: 'XIO', help: 'Passes power when its tag is OFF.' },
  { op: 'OTE', help: 'Turns its tag ON while the rung has power, OFF when it doesn’t.' },
  { op: 'OTL', help: 'Turns its tag ON and leaves it on, even after the rung loses power.' },
  { op: 'OTU', help: 'Turns a latched tag OFF.' },
  { op: 'TON', help: 'On-delay timer: counts while the rung has power; .DN turns on at the preset.', needs: 'TIMER' },
  { op: 'TOF', help: 'Off-delay timer: .DN is on while the rung has power and for the preset after it loses power.', needs: 'TIMER' },
  { op: 'CTU', help: 'Counter: adds 1 each time the rung goes from off to on; .DN turns on at the preset.', needs: 'COUNTER' },
  { op: 'RES', help: 'Resets a timer or counter back to 0.', needs: 'EITHER' },
  { op: 'MOV', help: 'Copies Source into Dest while the rung is true.', needs: 'NUMBER' },
  { op: 'ADD', help: 'Dest = A + B while the rung is true.', needs: 'NUMBER' },
  { op: 'SUB', help: 'Dest = A − B while the rung is true.', needs: 'NUMBER' },
  { op: 'MUL', help: 'Dest = A × B while the rung is true.', needs: 'NUMBER' },
  { op: 'DIV', help: 'Dest = A ÷ B while the rung is true.', needs: 'NUMBER' },
  { op: 'EQU', help: 'Passes power when A equals B.', needs: 'NUMBER' },
  { op: 'NEQ', help: 'Passes power when A is not equal to B.', needs: 'NUMBER' },
  { op: 'GRT', help: 'Passes power when A is greater than B.', needs: 'NUMBER' },
  { op: 'GEQ', help: 'Passes power when A is greater than or equal to B.', needs: 'NUMBER' },
  { op: 'LES', help: 'Passes power when A is less than B.', needs: 'NUMBER' },
  { op: 'LEQ', help: 'Passes power when A is less than or equal to B.', needs: 'NUMBER' },
  { op: 'LIM', help: 'Passes power when Low ≤ Test ≤ High.', needs: 'NUMBER' },
  { op: 'SCP', help: 'Scales Input from the In range to the Out range, into Dest.', needs: 'NUMBER' },
]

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

/** Ladder editor + simulated machine + run controls. */
export function Workbench({ tags, devices, program, onProgramChange, actions, plant, initial }: WorkbenchProps) {
  const [values, setValues] = useState<TagValues>(() => ({ ...initial }))
  const [trace, setTrace] = useState<PowerTrace | null>(null)
  const [running, setRunning] = useState(false)
  const [placing, setPlacing] = useState<Op | null>(null)
  const [machine, setMachine] = useState<PlantState>(plant?.initial ?? {})
  const [selected, setSelected] = useState<ElementAddr | null>(null)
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

  const edit = (next: Program) => {
    onProgramChange(next)
    setSelected(null)
  }

  const selectedEl = selected ? getElement(program, selected) : undefined

  const press = (name: string, down: boolean) =>
    setControls((prev) => {
      const held = new Set(prev.held)
      if (down) held.add(name)
      else held.delete(name)
      return { ...prev, held }
    })

  const flip = (name: string, on: boolean | number) =>
    setControls((prev) => ({ ...prev, switches: { ...prev.switches, [name]: on } }))

  return (
    <div className="bench">
      <div className="toolbar">
        <div className="palette" role="toolbar" aria-label="Instructions">
          {PALETTE.filter(({ needs }) => {
            if (!needs) return true
            const has = (type: string) => tags.some((t) => t.type === type)
            if (needs === 'NUMBER') return has('DINT') || has('REAL')
            return needs === 'EITHER' ? has('TIMER') || has('COUNTER') : has(needs)
          }).map(({ op, help }) => (
            <button
              key={op}
              className={`tool${placing === op ? ' active' : ''}`}
              title={help}
              aria-pressed={placing === op}
              onClick={() => setPlacing(placing === op ? null : op)}
            >
              <span className="symbol">{SYMBOLS[op]}</span>
              <span className="friendly">{FRIENDLY_NAMES[op]}</span>
              <span className="mnemonic">{op}</span>
            </button>
          ))}
        </div>
        <div className="actions">
          <button onClick={() => edit(addRung(program))}>+ Rung</button>
          <button
            disabled={!selected}
            onClick={() => selected && edit(wrapInBranch(program, selected))}
            title="Add a parallel path (OR) around the selected item"
          >
            Add branch
          </button>
          <button disabled={selectedEl?.kind !== 'branch'} onClick={() => selected && edit(addBranchPath(program, selected))}>
            + Branch path
          </button>
          <button disabled={!selected} onClick={() => selected && edit(removeElement(program, selected))}>
            Delete
          </button>
        </div>
      </div>

      <p className="hint">
        {placing
          ? `Click a + on a rung to place “${FRIENDLY_NAMES[placing]}” (${placing}). Click the tool again to cancel.`
          : 'Pick an instruction above, then click where it goes. Click an instruction on a rung to select it.'}
      </p>

      <Ladder
        program={program}
        tags={tags}
        values={values}
        trace={trace}
        placing={placing}
        selected={selected}
        problemRungs={new Set(problems.map((p) => p.rung))}
        onPlace={(addr, index) => {
          if (!placing) return
          onProgramChange(insertElement(program, addr, index, { kind: 'instruction', op: placing, tag: '' }))
          setSelected({ ...addr, index })
          setPlacing(null)
        }}
        onSelect={setSelected}
        onSetTag={(addr, tag) => onProgramChange(setTag(program, addr, tag))}
        onSetPreset={(addr, preset) => onProgramChange(setPreset(program, addr, preset))}
        onSetOperand={(addr, i, value) => onProgramChange(setOperand(program, addr, i, value))}
        onRemoveRung={(r) => edit(removeRung(program, r))}
        onRemovePath={(addr, p) => edit(removeBranchPath(program, addr, p))}
      />

      {problems.length > 0 && (
        <ul className="problems" aria-live="polite">
          {problems.map((p, i) => (
            <li key={i}>{p.message}</li>
          ))}
        </ul>
      )}

      <div className="run">
        <button className="primary" disabled={!canRun} onClick={() => setRunning(!isRunning)}>
          {isRunning ? '■ Stop' : '▶ Run'}
        </button>
        <button disabled={!canRun || isRunning} onClick={doScan} title="Run exactly one scan">
          Step one scan
        </button>
        <button
          onClick={() => {
            setRunning(false)
            setValues({ ...initial })
            setTrace(null)
            setMachine(plant?.initial ?? {})
          }}
          title="Stop, set every tag back to OFF and reset the machine"
        >
          Reset
        </button>
        <span className={`status${isRunning ? ' on' : ''}`}>{isRunning ? 'Running' : 'Stopped'}</span>
        <span className="run-spacer" />
        {actions}
      </div>

      <div className="controls">
        <div className="panel">
          <h3>Machine</h3>
          <MachineView devices={devices} controls={controls} values={values} machine={machine} onPress={press} onSwitch={flip} />
          {!isRunning && <p className="panel-note">Press Run so the controller reads the inputs and drives the outputs.</p>}
        </div>

        <div className="panel">
          <h3>Tags</h3>
          <table className="tags">
            <tbody>
              {tags.map((t) => {
                const on = t.type === 'BOOL' ? bit(values, t.name) : t.type === 'TIMER' || t.type === 'COUNTER' ? bit(values, `${t.name}.DN`) : false
                return (
                  <tr key={t.name}>
                    <td>
                      <span className={`lamp${on ? ' on' : ''}`} aria-hidden />
                    </td>
                    <td className="tag-name">{t.name}</td>
                    <td className="tag-value">{tagValueText(t, values)}</td>
                    <td className="tag-desc">{t.description}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

function tagValueText(t: IoTag, values: TagValues): string {
  if (t.type === 'BOOL') return bit(values, t.name) ? 'ON (1)' : 'OFF (0)'
  if (t.type === 'DINT') return String(Math.round(Number(values[t.name] ?? 0)))
  if (t.type === 'REAL') return Number(values[t.name] ?? 0).toFixed(2)
  const acc = Number(values[`${t.name}.ACC`] ?? 0)
  const pre = Number(values[`${t.name}.PRE`] ?? 0)
  const dn = bit(values, `${t.name}.DN`) ? ' · DN' : ''
  if (t.type === 'TIMER') return `${(acc / 1000).toFixed(1)} / ${(pre / 1000).toFixed(1)} s${dn}`
  return `${acc} / ${pre}${dn}`
}
