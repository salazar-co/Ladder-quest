import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { FRIENDLY_NAMES, scan, validate, type BitOp, type PowerTrace, type Program, type TagValues } from '../engine'
import { inputsFrom, type ControlState, type Device, type IoTag } from '../game/io'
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
  setTag,
  wrapInBranch,
  type ElementAddr,
} from './model'

const PALETTE: { op: BitOp; help: string }[] = [
  { op: 'XIC', help: 'Passes power when its tag is ON.' },
  { op: 'XIO', help: 'Passes power when its tag is OFF.' },
  { op: 'OTE', help: 'Turns its tag ON while the rung has power, OFF when it doesn’t.' },
  { op: 'OTL', help: 'Turns its tag ON and leaves it on, even after the rung loses power.' },
  { op: 'OTU', help: 'Turns a latched tag OFF.' },
]

const SCAN_MS = 100

export interface WorkbenchProps {
  tags: IoTag[]
  devices: Device[]
  program: Program
  onProgramChange: (program: Program) => void
  /** Extra buttons for the run bar, e.g. "Check my program". */
  actions?: ReactNode
}

/** Ladder editor + simulated machine + run controls. */
export function Workbench({ tags, devices, program, onProgramChange, actions }: WorkbenchProps) {
  const [values, setValues] = useState<TagValues>({})
  const [trace, setTrace] = useState<PowerTrace | null>(null)
  const [running, setRunning] = useState(false)
  const [placing, setPlacing] = useState<BitOp | null>(null)
  const [selected, setSelected] = useState<ElementAddr | null>(null)
  const [controls, setControls] = useState<ControlState>({ held: new Set(), switches: {} })

  const problems = useMemo(() => validate(program, tags), [program, tags])
  const inputs = useMemo(() => inputsFrom(tags, controls), [tags, controls])
  const canRun = problems.length === 0
  // An edit that breaks the program stops it.
  const isRunning = running && canRun

  // The scan loop reads the latest state through a ref, so the interval
  // doesn't restart on every change.
  const live = useRef({ program, inputs, values })
  useEffect(() => {
    live.current = { program, inputs, values }
  }, [program, inputs, values])

  const doScan = () => {
    const { program, inputs, values } = live.current
    const result = scan(program, values, inputs)
    live.current.values = result.tags
    setValues(result.tags)
    setTrace(result.trace)
  }

  useEffect(() => {
    if (!isRunning) return
    const id = setInterval(doScan, SCAN_MS)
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

  const flip = (name: string, on: boolean) => setControls((prev) => ({ ...prev, switches: { ...prev.switches, [name]: on } }))

  return (
    <div className="bench">
      <div className="toolbar">
        <div className="palette" role="toolbar" aria-label="Instructions">
          {PALETTE.map(({ op, help }) => (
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
            setValues({})
            setTrace(null)
          }}
          title="Stop and set every tag back to OFF"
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
          <MachineView devices={devices} controls={controls} values={values} onPress={press} onSwitch={flip} />
          {!isRunning && <p className="panel-note">Press Run so the controller reads the inputs and drives the outputs.</p>}
        </div>

        <div className="panel">
          <h3>Tags</h3>
          <table className="tags">
            <tbody>
              {tags.map((t) => {
                const on = values[t.name] ?? false
                return (
                  <tr key={t.name}>
                    <td>
                      <span className={`lamp${on ? ' on' : ''}`} aria-hidden />
                    </td>
                    <td className="tag-name">{t.name}</td>
                    <td className="tag-value">{on ? 'ON (1)' : 'OFF (0)'}</td>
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
