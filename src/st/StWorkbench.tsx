import { useRef, type ReactNode } from 'react'
import { bit, type TagValues } from '../engine'
import { setEditorPrefs, useEditorPrefs } from '../editor/editorStyle'
import { tagValueText } from '../editor/tagText'
import type { Device, IoTag, Plant } from '../game/io'
import { MachineView } from '../game/MachineView'
import { StProWorkbench } from './StProWorkbench'
import { useStBench } from './useStBench'

export interface StWorkbenchProps {
  tags: IoTag[]
  devices: Device[]
  code: string
  onCodeChange: (code: string) => void
  plant?: Plant
  initial?: TagValues
  actions?: ReactNode
}

/** Structured text editor + simulated machine + run controls, in the style the player picked. */
export function StWorkbench(props: StWorkbenchProps) {
  const { style } = useEditorPrefs()
  return style === 'pro' ? <StProWorkbench {...props} /> : <StFriendlyWorkbench {...props} />
}

function StFriendlyWorkbench(props: StWorkbenchProps) {
  const { devices, code, onCodeChange, tags, actions } = props
  const { values, machine, controls, compiled, isRunning, setRunning, doScan, reset, press, flip } = useStBench(props)
  const gutter = useRef<HTMLDivElement>(null)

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
          onClick={reset}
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
          <MachineView
            devices={devices}
            controls={controls}
            values={values}
            machine={machine}
            onPress={press}
            onSwitch={flip}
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
