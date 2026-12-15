import { useRef, useState } from 'react'
import { aliasMap } from '../editor/ioMap'
import { ControllerStatus, ErrorsPane, Organizer, ProBottom, ProTitleBar, StatusBar } from '../editor/ProChrome'
import { modeChangeError } from '../editor/proMode'
import { highlightSt } from './highlight'
import type { StWorkbenchProps } from './StWorkbench'
import { useStBench } from './useStBench'

const SNIPPETS: { label: string; name: string; help: string; text: string }[] = [
  { label: ':=', name: 'Assign', help: 'Assignment', text: ' := ' },
  { label: 'IF', name: 'If', help: 'IF … THEN … END_IF;', text: 'IF condition THEN\n  \nEND_IF;' },
  { label: 'ELSIF', name: 'Else if', help: 'Another condition inside an IF', text: 'ELSIF condition THEN\n  ' },
  { label: 'ELSE', name: 'Else', help: 'What to do when nothing above was true', text: 'ELSE\n  ' },
  { label: 'CASE', name: 'Case', help: 'CASE … OF … END_CASE;', text: 'CASE Step OF\n  0:\n    \n  1:\n    \nEND_CASE;' },
  { label: 'TON', name: 'Timer', help: 'Call a timer: My_Timer(IN := ..., PT := T#5s);', text: 'My_Timer(IN := condition, PT := T#5s);' },
  { label: '(* *)', name: 'Comment', help: 'Comment', text: '(*  *)' },
]

/** Pro structured text editor: Logix-style window, coloured code, line numbers, errors pane and tag monitor. */
export function StProWorkbench(props: StWorkbenchProps) {
  const { tags, devices, code, onCodeChange, actions } = props
  const { values, machine, controls, compiled, isRunning, setRunning, doScan, reset, press, flip } = useStBench(props)
  const [modeError, setModeError] = useState<string | null>(null)
  const [caret, setCaret] = useState({ line: 1, col: 1 })
  const area = useRef<HTMLTextAreaElement>(null)
  const overlay = useRef<HTMLPreElement>(null)
  const gutter = useRef<HTMLDivElement>(null)
  const canRun = !!compiled.program
  const errorCount = compiled.error ? 1 : 0
  const lines = code.split('\n').length
  const aliases = aliasMap(tags)

  const setMode = (run: boolean) => {
    const err = modeChangeError(run, canRun, errorCount)
    setModeError(err)
    if (!err) setRunning(run)
  }

  const updateCaret = () => {
    const t = area.current
    if (!t) return
    const before = code.slice(0, t.selectionStart)
    const line = before.split('\n').length
    setCaret({ line, col: t.selectionStart - before.lastIndexOf('\n') })
  }

  /** Replace the selection, then put the caret at `caretAt` within the new text. */
  const replaceSelection = (text: string, select?: [number, number]) => {
    const t = area.current
    if (!t) return
    const { selectionStart: a, selectionEnd: b } = t
    onCodeChange(code.slice(0, a) + text + code.slice(b))
    requestAnimationFrame(() => {
      t.focus()
      if (select) t.setSelectionRange(a + select[0], a + select[1])
      else t.setSelectionRange(a + text.length, a + text.length)
    })
  }

  /** Apply fn to every line touched by the selection. */
  const editLines = (fn: (line: string) => string) => {
    const t = area.current
    if (!t) return
    const start = code.lastIndexOf('\n', t.selectionStart - 1) + 1
    let end = code.indexOf('\n', Math.max(t.selectionEnd - 1, t.selectionStart))
    if (end < 0) end = code.length
    const changed = code.slice(start, end).split('\n').map(fn).join('\n')
    onCodeChange(code.slice(0, start) + changed + code.slice(end))
    requestAnimationFrame(() => {
      t.focus()
      t.setSelectionRange(start, start + changed.length)
    })
  }

  const toggleComment = () => {
    const t = area.current
    if (!t) return
    const start = code.lastIndexOf('\n', t.selectionStart - 1) + 1
    let end = code.indexOf('\n', Math.max(t.selectionEnd - 1, t.selectionStart))
    if (end < 0) end = code.length
    const all = code
      .slice(start, end)
      .split('\n')
      .every((l) => l.trim() === '' || l.trimStart().startsWith('//'))
    editLines((l) => (all ? l.replace(/^(\s*)\/\/ ?/, '$1') : l.trim() === '' ? l : `// ${l}`))
  }

  const syncScroll = () => {
    const t = area.current
    if (!t) return
    if (overlay.current) overlay.current.style.transform = `translate(${-t.scrollLeft}px, ${-t.scrollTop}px)`
    if (gutter.current) gutter.current.scrollTop = t.scrollTop
  }

  return (
    <div className="bench lx">
      <div className="lx-window">
        <ProTitleBar routine="MainRoutine" dirty={!isRunning} labels={false} />

        <div className="lx-top">
          <ControllerStatus isRunning={isRunning} errorCount={errorCount} canRun={canRun} onMode={setMode} onStep={doScan} onReset={reset} />
          <div className="lx-toolbar">
            <div className="lx-tools" role="toolbar" aria-label="Structured text">
              {SNIPPETS.map((s) => (
                <button
                  key={s.label}
                  className="lx-tool lx-st-tool"
                  title={s.help}
                  onClick={() => {
                    const pick = s.text.indexOf('condition')
                    replaceSelection(s.text, pick >= 0 ? [pick, pick + 'condition'.length] : undefined)
                  }}
                >
                  <span className="lx-mini-box">{s.label}</span>
                  <span className="lx-tool-label">{s.name}</span>
                </button>
              ))}
              <span className="lx-tool-sep" />
              <button className="lx-tool lx-st-tool" title="Comment or uncomment the selected lines (Ctrl+/)" onClick={toggleComment}>
                <span className="lx-mini-box">//</span>
                <span className="lx-tool-label">Comment</span>
              </button>
              <button className="lx-tool lx-st-tool" title="Indent the selected lines (Tab)" onClick={() => editLines((l) => `  ${l}`)}>
                <span className="lx-mini-box">→</span>
                <span className="lx-tool-label">Indent</span>
              </button>
              <button className="lx-tool lx-st-tool" title="Outdent the selected lines (Shift+Tab)" onClick={() => editLines((l) => l.replace(/^ {1,2}/, ''))}>
                <span className="lx-mini-box">←</span>
                <span className="lx-tool-label">Outdent</span>
              </button>
            </div>
            <div className="lx-tabs" role="tablist">
              <button role="tab" aria-selected className="active">
                Language Elements
              </button>
            </div>
          </div>
        </div>

        <div className="lx-body">
          <Organizer tags={tags} values={values} routine="MainRoutine" kind="st" />
          <section className="lx-routine">
            <div className="lx-doc-tabs">
              <span className="lx-doc-tab active">MainProgram - MainRoutine</span>
            </div>
            <div className={`lx-st${compiled.error ? ' has-error' : ''}`}>
              <div className="lx-st-gutter" ref={gutter} aria-hidden>
                {Array.from({ length: lines }, (_, i) => (
                  <div key={i} className={compiled.line === i + 1 ? 'err' : caret.line === i + 1 ? 'cur' : ''}>
                    {i + 1}
                  </div>
                ))}
              </div>
              <div className="lx-st-code">
                <pre className="lx-st-overlay" ref={overlay} aria-hidden>
                  {highlightSt(code, tags)}
                </pre>
                <textarea
                  ref={area}
                  value={code}
                  spellCheck={false}
                  aria-label="Structured text program"
                  rows={Math.max(14, lines + 1)}
                  onChange={(e) => onCodeChange(e.target.value)}
                  onScroll={syncScroll}
                  onSelect={updateCaret}
                  onKeyUp={updateCaret}
                  onClick={updateCaret}
                  onKeyDown={(e) => {
                    if (e.key === '/' && (e.ctrlKey || e.metaKey)) {
                      e.preventDefault()
                      toggleComment()
                    } else if (e.key === 'Tab') {
                      e.preventDefault()
                      const t = e.currentTarget
                      if (e.shiftKey) editLines((l) => l.replace(/^ {1,2}/, ''))
                      else if (t.selectionStart !== t.selectionEnd) editLines((l) => `  ${l}`)
                      else replaceSelection('  ')
                    }
                  }}
                />
              </div>
            </div>
          </section>
        </div>

        <ErrorsPane
          modeError={modeError}
          okText="Verify: MainRoutine — 0 errors, 0 warnings. Ready to go to Run mode."
          errors={compiled.error ? [{ text: `Error: ${compiled.error}` }] : []}
        />

        <StatusBar
          hint={
            aliases.size
              ? 'Tags or module addresses both work: Motor := Start_PB; is the same as Local:2:O.Data.0 := Local:1:I.Data.0;'
              : 'The routine runs top to bottom once every scan (every 0.1 s).'
          }
          right={[`Ln ${caret.line}, Col ${caret.col}`, isRunning ? 'Online · Run' : 'Online · Program']}
        />
      </div>

      <ProBottom tags={tags} values={values} devices={devices} controls={controls} machine={machine} isRunning={isRunning} onPress={press} onSwitch={flip} />

      {actions && <div className="run lx-actions">{actions}</div>}
    </div>
  )
}
