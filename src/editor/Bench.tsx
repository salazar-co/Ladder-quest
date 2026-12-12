import { useEffect, useMemo, useRef, useState } from 'react'
import { FRIENDLY_NAMES, scan, validate, type BitOp, type PowerTrace, type Program, type TagValues } from '../engine'
import { BENCH_PROGRAM, BENCH_TAGS, benchInputs } from './bench'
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

export function Bench() {
  const [program, setProgram] = useState<Program>(BENCH_PROGRAM)
  const [values, setValues] = useState<TagValues>({})
  const [trace, setTrace] = useState<PowerTrace | null>(null)
  const [running, setRunning] = useState(false)
  const [placing, setPlacing] = useState<BitOp | null>(null)
  const [selected, setSelected] = useState<ElementAddr | null>(null)
  const [held, setHeld] = useState<Set<string>>(new Set())
  const [switches, setSwitches] = useState<TagValues>({})

  const problems = useMemo(() => validate(program, BENCH_TAGS), [program])
  const inputs = useMemo(() => benchInputs(held, switches), [held, switches])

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
    setProgram(next)
    setSelected(null)
  }

  const selectedEl = selected ? getElement(program, selected) : undefined

  const press = (name: string, down: boolean) =>
    setHeld((prev) => {
      const next = new Set(prev)
      if (down) next.add(name)
      else next.delete(name)
      return next
    })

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
          <button disabled={!selected} onClick={() => selected && edit(wrapInBranch(program, selected))} title="Add a parallel path (OR) around the selected item">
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
        tags={BENCH_TAGS}
        values={values}
        trace={trace}
        placing={placing}
        selected={selected}
        problemRungs={new Set(problems.map((p) => p.rung))}
        onPlace={(addr, index) => {
          if (!placing) return
          const next = insertElement(program, addr, index, { kind: 'instruction', op: placing, tag: '' })
          setProgram(next)
          setSelected({ ...addr, index })
          setPlacing(null)
        }}
        onSelect={setSelected}
        onSetTag={(addr, tag) => setProgram(setTag(program, addr, tag))}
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

      <div className="controls">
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
        </div>

        <div className="panel">
          <h3>Inputs</h3>
          {BENCH_TAGS.filter((t) => t.io === 'input').map((t) =>
            t.momentary ? (
              <button
                key={t.name}
                className={`pb${held.has(t.name) ? ' held' : ''}${t.normallyClosed ? ' stop' : ''}`}
                title={t.description}
                onPointerDown={() => press(t.name, true)}
                onPointerUp={() => press(t.name, false)}
                onPointerLeave={() => press(t.name, false)}
                onKeyDown={(e) => (e.key === ' ' || e.key === 'Enter') && press(t.name, true)}
                onKeyUp={() => press(t.name, false)}
              >
                {t.name}
                <small>{t.normallyClosed ? 'hold to press (NC)' : 'hold to press'}</small>
              </button>
            ) : (
              <label key={t.name} className="switch" title={t.description}>
                <input
                  type="checkbox"
                  checked={switches[t.name] ?? false}
                  onChange={(e) => setSwitches({ ...switches, [t.name]: e.target.checked })}
                />
                {t.name}
              </label>
            ),
          )}
        </div>

        <div className="panel">
          <h3>Outputs and tags</h3>
          <table className="tags">
            <tbody>
              {BENCH_TAGS.map((t) => {
                const on = values[t.name] ?? false
                return (
                  <tr key={t.name}>
                    <td>
                      <span className={`lamp${on ? ' on' : ''}${t.name.startsWith('Red') ? ' red' : ''}`} aria-hidden />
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
