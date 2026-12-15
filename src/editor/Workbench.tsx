import { useState } from 'react'
import { FRIENDLY_NAMES, bit, type Op, type Program } from '../engine'
import { setEditorPrefs, useEditorPrefs } from './editorStyle'
import { StudioWorkbench } from './StudioWorkbench'
import { useBench, type WorkbenchProps } from './useBench'
import { MachineView } from '../game/MachineView'
import { Ladder } from './Ladder'
import { SYMBOLS } from './symbols'
import { availableTools } from './palette'
import { tagValueText } from './tagText'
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

export type { WorkbenchProps } from './useBench'

/** Ladder editor + simulated machine + run controls, in the style the player picked. */
export function Workbench(props: WorkbenchProps) {
  const { style } = useEditorPrefs()
  return style === 'pro' ? <StudioWorkbench {...props} /> : <FriendlyWorkbench {...props} />
}

/** The original beginner editor: big friendly buttons on a dark sheet. */
function FriendlyWorkbench(props: WorkbenchProps) {
  const { tags, devices, program, onProgramChange, actions } = props
  const bench = useBench(props)
  const { values, trace, machine, controls, problems, canRun, isRunning, setRunning, doScan, press, flip } = bench
  const [placing, setPlacing] = useState<Op | null>(null)
  const [selected, setSelected] = useState<ElementAddr | null>(null)

  const edit = (next: Program) => {
    onProgramChange(next)
    setSelected(null)
  }

  const selectedEl = selected ? getElement(program, selected) : undefined

  return (
    <div className="bench">
      <div className="toolbar">
        <div className="palette" role="toolbar" aria-label="Instructions">
          {availableTools(tags).map(({ op, help }) => (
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
          onClick={bench.reset}
          title="Stop, set every tag back to OFF and reset the machine"
        >
          Reset
        </button>
        <span className={`status${isRunning ? ' on' : ''}`}>{isRunning ? 'Running' : 'Stopped'}</span>
        <span className="run-spacer" />
        <button onClick={() => setEditorPrefs({ style: 'pro' })} title="Switch to the pro editor, laid out like Studio 5000 Logix Designer">
          Pro editor
        </button>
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
