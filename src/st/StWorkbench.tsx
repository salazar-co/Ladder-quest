import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { SCAN_TIME_MS, bit, type TagValues } from '../engine'
import { tagValueText } from '../editor/tagText'
import { inputsFrom, type ControlState, type Device, type IoTag, type Plant, type PlantState } from '../game/io'
import { MachineView } from '../game/MachineView'
import { runSt, tryCompile } from './st'

interface Props {
  tags: IoTag[]
  devices: Device[]
  code: string
  onCodeChange: (code: string) => void
  plant?: Plant
  initial?: TagValues
  actions?: ReactNode
}

/** Structured text editor + simulated machine + run controls. */
export function StWorkbench({ tags, devices, code, onCodeChange, plant, initial, actions }: Props) {
  const [values, setValues] = useState<TagValues>(() => ({ ...initial }))
  const [machine, setMachine] = useState<PlantState>(plant?.initial ?? {})
  const [running, setRunning] = useState(false)
  const [controls, setControls] = useState<ControlState>({ held: new Set(), switches: {} })
  const gutter = useRef<HTMLDivElement>(null)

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

  const lines = code.split('\n').length

  return (
    <div className="bench st-bench">
      <p className="hint">Type your program below. It runs top to bottom, once every scan (every 0.1 s). Changes take effect right away.</p>
      <div className={`st-editor${compiled.error ? ' has-error' : ''}`}>
        <div className="st-gutter" ref={gutter} aria-hidden>
          {Array.from({ length: lines }, (_, i) => (
            <div key={i} className={compiled.line === i + 1 ? 'err' : ''}>
              {i + 1}
            </div>
          ))}
        </div>
        <textarea
          className="st-code"
          value={code}
          spellCheck={false}
          aria-label="Structured text program"
          rows={Math.max(10, lines + 1)}
          onChange={(e) => onCodeChange(e.target.value)}
          onScroll={(e) => gutter.current && (gutter.current.scrollTop = e.currentTarget.scrollTop)}
          onKeyDown={(e) => {
            if (e.key !== 'Tab') return
            e.preventDefault()
            const t = e.currentTarget
            const { selectionStart: a, selectionEnd: b } = t
            onCodeChange(code.slice(0, a) + '  ' + code.slice(b))
            requestAnimationFrame(() => t.setSelectionRange(a + 2, a + 2))
          }}
        />
      </div>
      {compiled.error ? (
        <ul className="problems" aria-live="polite">
          <li>{compiled.error}</li>
        </ul>
      ) : (
        <p className="st-ok">✓ The program makes sense to the controller.</p>
      )}

      <div className="run">
        <button className="primary" disabled={!compiled.program} onClick={() => setRunning(!isRunning)}>
          {isRunning ? '■ Stop' : '▶ Run'}
        </button>
        <button disabled={!compiled.program || isRunning} onClick={doScan} title="Run exactly one scan">
          Step one scan
        </button>
        <button
          onClick={() => {
            setRunning(false)
            setValues({ ...initial })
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
          <MachineView
            devices={devices}
            controls={controls}
            values={values}
            machine={machine}
            onPress={(name, down) =>
              setControls((prev) => {
                const held = new Set(prev.held)
                if (down) held.add(name)
                else held.delete(name)
                return { ...prev, held }
              })
            }
            onSwitch={(name, on) => setControls((prev) => ({ ...prev, switches: { ...prev.switches, [name]: on } }))}
          />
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
