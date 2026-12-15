import { useState, type KeyboardEvent, type ReactNode } from 'react'
import { FRIENDLY_NAMES, OPERANDS, PRESET_OPS, type Instruction, type Op, type Program } from '../engine'
import { useEditorPrefs } from './editorStyle'
import { resolveAddresses, aliasMap } from './ioMap'
import { ControllerStatus, ErrorsPane, Organizer, ProBottom, ProTitleBar, StatusBar } from './ProChrome'
import { modeChangeError } from './proMode'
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
    const err = modeChangeError(run, canRun, problems.length)
    setModeError(err)
    if (!err) setRunning(run)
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
        <ProTitleBar routine="MainRoutine" dirty={!isRunning} />

        <div className="lx-top">
          <ControllerStatus
            isRunning={isRunning}
            errorCount={problems.length}
            canRun={canRun}
            onMode={setMode}
            onStep={doScan}
            onReset={bench.reset}
          />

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
          <Organizer tags={tags} values={values} routine="MainRoutine" kind="ladder" />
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
              aliases={aliasMap(tags)}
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
                onProgramChange(replaceRungElements(program, r, resolveAddresses(els, tags)))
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

        <ErrorsPane
          modeError={modeError}
          okText="Verify: MainRoutine — 0 errors, 0 warnings. Ready to go to Run mode."
          errors={problems.map((p) => ({
            text: `Error: ${p.message}`,
            onClick: () => {
              setSelected(null)
              setSelectedRung(p.rung)
            },
          }))}
        />

        <StatusBar
          hint={hint}
          right={[
            currentRung !== null ? `Rung ${currentRung} of ${program.rungs.length}` : `${program.rungs.length} rungs`,
            isRunning ? 'Online · Run' : 'Online · Program',
          ]}
        />
      </div>

      <ProBottom tags={tags} values={values} devices={devices} controls={controls} machine={machine} isRunning={isRunning} onPress={press} onSwitch={flip} />

      {actions && <div className="run lx-actions">{actions}</div>}
    </div>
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
