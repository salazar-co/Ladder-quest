import { useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react'
import { FRIENDLY_NAMES, OPERANDS, PRESET_OPS, STATUS_BITS, bit, type Instruction, type Op, type Program, type TagValues } from '../engine'
import type { IoTag } from '../game/io'
import { MachineView } from '../game/MachineView'
import { setEditorPrefs, useEditorPrefs } from './editorStyle'
import {
  addBranchPath,
  addRung,
  getElement,
  insertElement,
  removeBranchPath,
  removeElement,
  removeRung,
  replaceRungElements,
  setOperand,
  setPreset,
  setRungComment,
  setTag,
  wrapInBranch,
  type ElementAddr,
} from './model'
import { TOOL_GROUPS, availableTools, type Tool, type ToolGroup } from './palette'
import { BOX_TITLES } from './boxText'
import { Glyph, OperandLists, StudioLadder } from './StudioLadder'
import { useBench, type WorkbenchProps } from './useBench'
import './studio.css'

type Tab = 'Favorites' | ToolGroup
const FAVORITES: Op[] = ['XIC', 'XIO', 'OTE', 'OTL', 'OTU', 'TON', 'TOF', 'CTU', 'RES', 'MOV', 'GRT', 'EQU']

/**
 * The pro editor: laid out like a Logix-style programming tool. A controller
 * organizer on the left, an instruction toolbar with tabs, a white ladder
 * sheet with box instructions, a mode switch, an errors pane and a tag
 * monitor.
 */
export function StudioWorkbench(props: WorkbenchProps) {
  const { tags, devices, program, onProgramChange, actions } = props
  const bench = useBench(props)
  const { values, trace, machine, controls, problems, canRun, isRunning, setRunning, doScan, press, flip } = bench
  const prefs = useEditorPrefs()
  const [tab, setTab] = useState<Tab>('Favorites')
  const [placing, setPlacing] = useState<Op | null>(null)
  const [selected, setSelected] = useState<ElementAddr | null>(null)
  const [selectedRung, setSelectedRung] = useState<number | null>(null)
  const [textRung, setTextRung] = useState<number | null>(null)
  const [commentRung, setCommentRung] = useState<number | null>(null)
  const [modeError, setModeError] = useState<string | null>(null)

  const tools = availableTools(tags)
  const byOp = new Map(tools.map((t) => [t.op, t]))
  const tabs = (['Favorites', ...Object.keys(TOOL_GROUPS)] as Tab[]).filter(
    (t) => t === 'Favorites' || TOOL_GROUPS[t as ToolGroup].some((op) => byOp.has(op)),
  )
  const tabTools = (tab === 'Favorites' ? FAVORITES : TOOL_GROUPS[tab]).flatMap((op) => byOp.get(op) ?? [])

  const selectedEl = selected ? getElement(program, selected) : undefined
  const currentRung = selected?.rung ?? selectedRung

  const edit = (next: Program, select: ElementAddr | null = null) => {
    onProgramChange(next)
    setSelected(select)
    if (select) setSelectedRung(null)
  }

  const newInstruction = (op: Op): Instruction => ({ kind: 'instruction', op, tag: '' })

  /** Toolbar click: insert after the selection, like a real editor, or start placing. */
  const applyTool = (op: Op) => {
    if (selected && selectedEl) {
      const at = { ...selected, index: selected.index + 1 }
      edit(insertElement(program, selected, at.index, newInstruction(op)), at)
    } else if (selectedRung !== null && program.rungs[selectedRung]) {
      const index = program.rungs[selectedRung].elements.length
      edit(insertElement(program, { rung: selectedRung, steps: [] }, index, newInstruction(op)), { rung: selectedRung, steps: [], index })
    } else {
      setPlacing(placing === op ? null : op)
    }
  }

  const addNewRung = () => {
    const index = currentRung === null ? program.rungs.length : currentRung + 1
    onProgramChange(addRung(program, index))
    setSelected(null)
    setSelectedRung(index)
  }

  const addBranchLevel = () => {
    if (!selected) return
    if (selectedEl?.kind === 'branch') return edit(addBranchPath(program, selected), selected)
    const last = selected.steps.at(-1)
    if (last) {
      const branch = { rung: selected.rung, steps: selected.steps.slice(0, -1), index: last.el }
      edit(addBranchPath(program, branch), branch)
    }
  }

  const deleteSelection = () => {
    if (selected) edit(removeElement(program, selected))
    else if (selectedRung !== null) {
      onProgramChange(removeRung(program, selectedRung))
      setSelectedRung(null)
    }
  }

  const onKeyDown = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement
    if (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA') return
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault()
      deleteSelection()
    } else if (e.key === 'Escape') {
      setPlacing(null)
      setSelected(null)
      setSelectedRung(null)
    } else if (e.key === 'Enter' && currentRung !== null) {
      e.preventDefault()
      setTextRung(currentRung)
    }
  }

  const setMode = (run: boolean) => {
    if (run && !canRun) {
      setModeError(`Can't go to Run mode: the routine has ${problems.length} error${problems.length === 1 ? '' : 's'}. Fix them first.`)
      return
    }
    setModeError(null)
    setRunning(run)
  }

  const hint = placing
    ? `Click a + on a rung to place ${placing} (${FRIENDLY_NAMES[placing]}). Esc cancels.`
    : selected
      ? 'Toolbar instructions go right after the selection. Del deletes it. Enter types the rung as text.'
      : selectedRung !== null
        ? `Rung ${selectedRung} selected. Toolbar instructions go on the end of it. Double-click the number to type it as text.`
        : 'Select a rung number or an instruction, then pick from the toolbar. Double-click a rung number to type it as text.'

  return (
    <div className="bench lx">
      <div className="lx-window">
        <div className="lx-titlebar">
          <span className="lx-title-icon" aria-hidden />
          Ladder Quest Logix · MainProgram - MainRoutine{isRunning ? '' : '*'}
          <span className="lx-title-spacer" />
          <label className="lx-check" title="Show the beginner name under each instruction">
            <input type="checkbox" checked={prefs.friendlyNames} onChange={(e) => setEditorPrefs({ friendlyNames: e.target.checked })} />
            Beginner labels
          </label>
          <button className="lx-flat" onClick={() => setEditorPrefs({ style: 'friendly' })} title="Go back to the big-button beginner editor">
            Beginner editor
          </button>
        </div>

        <div className="lx-top">
          <div className="lx-ctrl">
            <div className={`lx-mode${isRunning ? ' run' : ''}`}>
              <select
                value={isRunning ? 'run' : 'prog'}
                aria-label="Controller mode"
                onChange={(e) => setMode(e.target.value === 'run')}
              >
                <option value="prog">Rem Prog</option>
                <option value="run">Rem Run</option>
              </select>
              <span>{isRunning ? 'Run Mode' : 'Program Mode'}</span>
            </div>
            <div className="lx-leds">
              <Led label="RUN" on={isRunning} />
              <Led label="OK" on />
              <Led label="BAT" on />
              <Led label="I/O" on={isRunning} />
            </div>
            <div className="lx-ctrl-lines">
              <span>No Forces</span>
              <span>{problems.length ? `${problems.length} Error${problems.length === 1 ? '' : 's'}` : 'No Errors'}</span>
              <span className="lx-ctrl-path">Path: SIM\Backplane\0</span>
            </div>
            <div className="lx-ctrl-buttons">
              <button onClick={() => setMode(!isRunning)} className={isRunning ? 'lx-stop' : 'lx-run'} title="Switch between Run and Program mode">
                {isRunning ? '■ Program' : '▶ Run'}
              </button>
              <button disabled={!canRun || isRunning} onClick={doScan} title="Run exactly one scan, then stop">
                Step scan
              </button>
              <button onClick={bench.reset} title="Go to Program mode, set every tag back to its start value and reset the machine">
                Reset
              </button>
            </div>
          </div>

          <div className="lx-toolbar">
            <div className="lx-tools" role="toolbar" aria-label="Instructions">
              <ToolButton label="Rung" help="Add a rung below the selected one" onClick={addNewRung}>
                <svg width={28} height={20} viewBox="0 0 28 20" aria-hidden>
                  <line x1={2} y1={2} x2={2} y2={18} />
                  <line x1={26} y1={2} x2={26} y2={18} />
                  <line x1={2} y1={10} x2={26} y2={10} />
                </svg>
              </ToolButton>
              <ToolButton label="Branch" help="Put a parallel branch (OR) around the selected instruction" disabled={!selected} onClick={() => selected && edit(wrapInBranch(program, selected), selected)}>
                <svg width={28} height={20} viewBox="0 0 28 20" aria-hidden>
                  <path d="M2 5 H26 M5 5 V15 H23 V5" fill="none" />
                </svg>
              </ToolButton>
              <ToolButton label="Level" help="Add another level to the selected branch" disabled={!selected || (selectedEl?.kind !== 'branch' && selected.steps.length === 0)} onClick={addBranchLevel}>
                <svg width={28} height={20} viewBox="0 0 28 20" aria-hidden>
                  <path d="M5 2 V18 M23 2 V18 M5 10 H23 M5 18 H23" fill="none" />
                </svg>
              </ToolButton>
              <ToolButton label="Delete" help="Delete the selection (Del key)" disabled={!selected && selectedRung === null} onClick={deleteSelection}>
                <span className="lx-tool-x">✕</span>
              </ToolButton>
              <span className="lx-tool-sep" />
              {tabTools.map((tool) => (
                <InstrButton key={tool.op} tool={tool} active={placing === tool.op} onClick={() => applyTool(tool.op)} />
              ))}
            </div>
            <div className="lx-tabs" role="tablist">
              {tabs.map((t) => (
                <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'active' : ''} onClick={() => setTab(t)}>
                  {t}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="lx-body">
          <Organizer tags={tags} devicesCount={devices.length} />
          <section className="lx-routine">
            <div className="lx-doc-tabs">
              <span className="lx-doc-tab active">MainProgram - MainRoutine</span>
            </div>
            <OperandLists tags={tags} />
            <StudioLadder
              program={program}
              tags={tags}
              values={values}
              trace={trace}
              placing={placing}
              selected={selected}
              selectedRung={selected ? null : selectedRung}
              problemRungs={new Set(problems.map((p) => p.rung))}
              friendlyNames={prefs.friendlyNames}
              textRung={textRung}
              commentRung={commentRung}
              onKeyDown={onKeyDown}
              onPlace={(addr, index) => {
                if (!placing) return
                edit(insertElement(program, addr, index, newInstruction(placing)), { ...addr, index })
                setPlacing(null)
              }}
              onSelect={(a) => {
                setSelected(a)
                if (a) setSelectedRung(null)
              }}
              onSelectRung={setSelectedRung}
              onOpenText={setTextRung}
              onOpenComment={setCommentRung}
              onSetRungText={(r, els) => {
                onProgramChange(replaceRungElements(program, r, els))
                setTextRung(null)
                setSelected(null)
                setSelectedRung(r)
              }}
              onSetComment={(r, text) => {
                onProgramChange(setRungComment(program, r, text))
                setCommentRung(null)
              }}
              onSetTag={(addr, tag) => onProgramChange(setTag(program, addr, tag))}
              onSetPreset={(addr, preset) => onProgramChange(setPreset(program, addr, preset))}
              onSetOperand={(addr, i, value) => onProgramChange(setOperand(program, addr, i, value))}
              onRemovePath={(addr, p) => edit(removeBranchPath(program, addr, p))}
            />
            <div className="lx-sheet-actions">
              <button className="lx-flat" disabled={currentRung === null} onClick={() => currentRung !== null && setTextRung(currentRung)}>
                Edit rung as text
              </button>
              <button className="lx-flat" disabled={currentRung === null} onClick={() => currentRung !== null && setCommentRung(currentRung)}>
                Rung comment
              </button>
            </div>
          </section>
        </div>

        <div className={`lx-errors${problems.length || modeError ? ' bad' : ''}`} aria-live="polite">
          <div className="lx-pane-title">Errors</div>
          {modeError && <div className="lx-error-line">{modeError}</div>}
          {problems.length === 0 ? (
            <div className="lx-ok-line">Verify: MainRoutine — 0 errors, 0 warnings. Ready to go to Run mode.</div>
          ) : (
            problems.map((p, i) => (
              <button
                key={i}
                className="lx-error-line"
                onClick={() => {
                  setSelected(null)
                  setSelectedRung(p.rung)
                }}
              >
                Error: {p.message}
              </button>
            ))
          )}
        </div>

        <div className="lx-statusbar">
          <span>{hint}</span>
          <span className="lx-title-spacer" />
          <span>{currentRung !== null ? `Rung ${currentRung} of ${program.rungs.length}` : `${program.rungs.length} rungs`}</span>
          <span>{isRunning ? 'Online · Run' : 'Online · Program'}</span>
        </div>
      </div>

      <div className="lx-bottom">
        <div className="lx-panel" id="lx-tags">
          <div className="lx-pane-title">Monitor Tags · Controller Tags</div>
          <TagMonitor tags={tags} values={values} />
        </div>
        <div className="panel lx-machine">
          <h3>Machine</h3>
          <MachineView devices={devices} controls={controls} values={values} machine={machine} onPress={press} onSwitch={flip} />
          {!isRunning && <p className="panel-note">Switch the controller to Rem Run so it reads the inputs and drives the outputs.</p>}
        </div>
      </div>

      {actions && <div className="run lx-actions">{actions}</div>}
    </div>
  )
}

function Led({ label, on }: { label: string; on: boolean }) {
  return (
    <span className="lx-led">
      <span className={`lx-led-dot${on ? ' on' : ''}`} aria-hidden />
      {label}
    </span>
  )
}

function ToolButton({ label, help, disabled, onClick, children }: { label: string; help: string; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button className="lx-tool" title={help} aria-label={label} disabled={disabled} onClick={onClick}>
      {children}
      <span className="lx-tool-label">{label}</span>
    </button>
  )
}

function InstrButton({ tool, active, onClick }: { tool: Tool; active: boolean; onClick: () => void }) {
  const box = !!OPERANDS[tool.op] || PRESET_OPS.has(tool.op)
  return (
    <button
      className={`lx-tool${active ? ' active' : ''}`}
      title={`${tool.op}${BOX_TITLES[tool.op] ? ` (${BOX_TITLES[tool.op]})` : ''}: ${tool.help}`}
      aria-label={`${tool.op} ${FRIENDLY_NAMES[tool.op]}`}
      aria-pressed={active}
      onClick={onClick}
    >
      {box ? <span className="lx-mini-box">{tool.op}</span> : <Glyph op={tool.op} />}
      <span className="lx-tool-label">{tool.op}</span>
    </button>
  )
}

function Organizer({ tags, devicesCount }: { tags: IoTag[]; devicesCount: number }) {
  const inputs = tags.filter((t) => t.io === 'input').length
  const outputs = tags.filter((t) => t.io === 'output').length
  return (
    <nav className="lx-organizer" aria-label="Controller organizer">
      <div className="lx-pane-title">Controller Organizer</div>
      <ul>
        <li className="open">
          <span className="lx-node lx-ico-folder">Controller LadderQuest</span>
          <ul>
            <li>
              <a className="lx-node lx-ico-tags" href="#lx-tags" onClick={(e) => scrollTo(e, 'lx-tags')}>
                Controller Tags ({tags.length})
              </a>
            </li>
            <li>
              <span className="lx-node lx-ico-folder">Controller Fault Handler</span>
            </li>
            <li>
              <span className="lx-node lx-ico-folder">Power-Up Handler</span>
            </li>
          </ul>
        </li>
        <li className="open">
          <span className="lx-node lx-ico-folder">Tasks</span>
          <ul>
            <li className="open">
              <span className="lx-node lx-ico-task">MainTask</span>
              <ul>
                <li className="open">
                  <span className="lx-node lx-ico-program">MainProgram</span>
                  <ul>
                    <li>
                      <span className="lx-node lx-ico-tags">Parameters and Local Tags</span>
                    </li>
                    <li>
                      <span className="lx-node lx-ico-routine current">MainRoutine</span>
                    </li>
                  </ul>
                </li>
              </ul>
            </li>
          </ul>
        </li>
        <li className="open">
          <span className="lx-node lx-ico-folder">I/O Configuration</span>
          <ul>
            <li>
              <span className="lx-node lx-ico-module">[1] Sim Input ({inputs} pts)</span>
            </li>
            <li>
              <span className="lx-node lx-ico-module">[2] Sim Output ({outputs} pts)</span>
            </li>
            <li>
              <span className="lx-node lx-ico-module">Machine ({devicesCount} devices)</span>
            </li>
          </ul>
        </li>
      </ul>
    </nav>
  )
}

function scrollTo(e: MouseEvent, id: string) {
  e.preventDefault()
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
}

const usage = (t: IoTag) => (t.io === 'input' ? 'Input' : t.io === 'output' ? 'Output' : 'Local')

function monitorValue(t: IoTag, values: TagValues): string {
  if (t.type === 'BOOL') return bit(values, t.name) ? '1' : '0'
  if (t.type === 'DINT') return String(Math.round(Number(values[t.name] ?? 0)))
  if (t.type === 'REAL') return Number(values[t.name] ?? 0).toFixed(3)
  return '{...}'
}

/** Tag monitor grid: name, value, style, data type, usage and description. Timers and counters expand. */
function TagMonitor({ tags, values }: { tags: IoTag[]; values: TagValues }) {
  const [open, setOpen] = useState<Set<string>>(new Set())
  const toggle = (name: string) =>
    setOpen((prev) => {
      const next = new Set(prev)
      if (next.has(name)) next.delete(name)
      else next.add(name)
      return next
    })
  return (
    <table className="lx-monitor">
      <thead>
        <tr>
          <th>Name</th>
          <th>Value</th>
          <th>Style</th>
          <th>Data Type</th>
          <th>Usage</th>
          <th>Description</th>
        </tr>
      </thead>
      <tbody>
        {tags.flatMap((t) => {
          const struct = t.type === 'TIMER' || t.type === 'COUNTER'
          const isOpen = open.has(t.name)
          const rows = [
            <tr key={t.name} className={t.type === 'BOOL' && bit(values, t.name) ? 'on' : ''}>
              <td className="lx-mon-name">
                {struct ? (
                  <button className="lx-expand" onClick={() => toggle(t.name)} aria-expanded={isOpen} aria-label={`${isOpen ? 'Collapse' : 'Expand'} ${t.name}`}>
                    {isOpen ? '−' : '+'}
                  </button>
                ) : (
                  <span className="lx-expand-pad" />
                )}
                {t.name}
              </td>
              <td className="lx-mon-value">{monitorValue(t, values)}</td>
              <td>{struct ? '' : t.type === 'REAL' ? 'Float' : 'Decimal'}</td>
              <td>{t.type}</td>
              <td>{usage(t)}</td>
              <td className="lx-mon-desc">{t.description}</td>
            </tr>,
          ]
          if (struct && isOpen) {
            const members = [...['PRE', 'ACC'].map((m) => ({ m, num: true })), ...(STATUS_BITS[t.type] ?? []).map((m) => ({ m, num: false }))]
            for (const { m, num } of members) {
              const v = values[`${t.name}.${m}`]
              rows.push(
                <tr key={`${t.name}.${m}`} className={`lx-member${!num && v ? ' on' : ''}`}>
                  <td className="lx-mon-name">
                    <span className="lx-expand-pad" />
                    <span className="lx-indent">
                      {t.name}.{m}
                    </span>
                  </td>
                  <td className="lx-mon-value">{num ? Math.round(Number(v ?? 0)) : v ? '1' : '0'}</td>
                  <td>Decimal</td>
                  <td>{num ? 'DINT' : 'BOOL'}</td>
                  <td>{usage(t)}</td>
                  <td className="lx-mon-desc">{memberHelp(t.type, m)}</td>
                </tr>,
              )
            }
          }
          return rows
        })}
      </tbody>
    </table>
  )
}

function memberHelp(type: string, m: string): string {
  const timer = type === 'TIMER'
  switch (m) {
    case 'PRE':
      return timer ? 'Preset, in ms' : 'Preset count'
    case 'ACC':
      return timer ? 'Accumulated time, in ms' : 'Accumulated count'
    case 'EN':
      return 'Enable: the rung into the timer is true'
    case 'TT':
      return 'Timer timing'
    case 'DN':
      return 'Done'
    case 'CU':
      return 'Count up enable'
    default:
      return ''
  }
}
