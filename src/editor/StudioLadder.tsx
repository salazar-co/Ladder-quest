import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode, type SyntheticEvent } from 'react'
import {
  FRIENDLY_NAMES,
  OPERANDS,
  OUTPUT_OPS,
  PRESET_OPS,
  bit,
  type Element,
  type Instruction,
  type Op,
  type PowerTrace,
  type Program,
  type TagValues,
} from '../engine'
import type { IoTag } from '../game/io'
import { sameElement, traceKey, type ElementAddr, type SeriesAddr } from './model'
import { RungTextError, parseRung, rungToText } from './rungText'
import { BOX_TITLES, ROW_NAMES } from './boxText'
import { numericChoices, tagChoices } from './tagChoices'

export interface StudioLadderProps {
  program: Program
  tags: IoTag[]
  values: TagValues
  trace: PowerTrace | null
  placing: Op | null
  selected: ElementAddr | null
  selectedRung: number | null
  problemRungs: Set<number>
  friendlyNames: boolean
  /** Module address of each I/O alias tag, shown under the tag like <Local:1:I.Data.0>. */
  aliases: Map<string, string>
  /** Rung whose text editor is open. */
  textRung: number | null
  commentRung: number | null
  onPlace: (addr: SeriesAddr, index: number) => void
  onSelect: (addr: ElementAddr | null) => void
  onSelectRung: (rung: number | null) => void
  onOpenText: (rung: number | null) => void
  onOpenComment: (rung: number | null) => void
  onSetRungText: (rung: number, elements: Element[]) => void
  onSetComment: (rung: number, comment: string) => void
  onSetTag: (addr: ElementAddr, tag: string) => void
  onSetPreset: (addr: ElementAddr, preset: number | undefined) => void
  onSetOperand: (addr: ElementAddr, index: number, value: string) => void
  onRemovePath: (branch: ElementAddr, path: number) => void
  onKeyDown: (e: KeyboardEvent) => void
}

/** A white ladder sheet in the style of Logix editors: rung numbers, rails, (End). */
export function StudioLadder(props: StudioLadderProps) {
  const { program, trace } = props
  const powered = trace !== null
  return (
    <div
      className="lx-sheet"
      tabIndex={0}
      aria-label="Ladder routine"
      onKeyDown={props.onKeyDown}
      onClick={() => {
        props.onSelect(null)
        props.onSelectRung(null)
      }}
    >
      {program.rungs.map((r, i) => {
        const rungSelected = props.selectedRung === i
        return (
          <div key={i} className={`lx-rung${rungSelected ? ' selected' : ''}${props.problemRungs.has(i) ? ' has-problem' : ''}`}>
            {props.commentRung === i ? (
              <CommentEditor initial={r.comment ?? ''} onDone={(text) => (text === null ? props.onOpenComment(null) : props.onSetComment(i, text))} />
            ) : (
              r.comment && (
                <div
                  className="lx-comment"
                  title="Double-click to edit the rung comment"
                  onDoubleClick={(e) => {
                    e.stopPropagation()
                    props.onOpenComment(i)
                  }}
                >
                  {r.comment}
                </div>
              )
            )}
            <div className="lx-rung-row">
              <button
                className="lx-rung-num"
                title={`Rung ${i}. Click to select, double-click to type the rung as text.`}
                onClick={(e) => {
                  e.stopPropagation()
                  props.onSelect(null)
                  props.onSelectRung(i)
                }}
                onDoubleClick={(e) => {
                  e.stopPropagation()
                  props.onOpenText(i)
                }}
              >
                {props.problemRungs.has(i) && <span className="lx-err-mark" aria-label="has errors">✕</span>}
                {i}
              </button>
              <div className={`lx-rail${powered ? ' powered' : ''}`} />
              <Series {...props} addr={{ rung: i, steps: [] }} elements={r.elements} powerIn={powered ? true : null} grow />
              <div className={`lx-rail${powered ? ' powered' : ''}`} />
            </div>
            {props.textRung === i && (
              <RungTextEditor
                initial={rungToText(r.elements)}
                onAccept={(els) => props.onSetRungText(i, els)}
                onCancel={() => props.onOpenText(null)}
              />
            )}
          </div>
        )
      })}
      <div className="lx-rung end">
        <div className="lx-rung-row">
          <span className="lx-rung-num" />
          <div className="lx-rail" />
          <div className="lx-end">(End)</div>
          <div className="lx-rail" />
        </div>
      </div>
    </div>
  )
}

function RungTextEditor({ initial, onAccept, onCancel }: { initial: string; onAccept: (els: Element[]) => void; onCancel: () => void }) {
  const [text, setText] = useState(initial)
  const [error, setError] = useState<string | null>(null)
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => {
    ref.current?.focus()
    ref.current?.select()
  }, [])
  const accept = () => {
    try {
      onAccept(parseRung(text))
    } catch (e) {
      if (e instanceof RungTextError) setError(e.message)
      else throw e
    }
  }
  return (
    <div className="lx-text-editor" onClick={(e) => e.stopPropagation()}>
      <input
        ref={ref}
        value={text}
        spellCheck={false}
        aria-label="Rung text"
        onChange={(e) => {
          setText(e.target.value)
          setError(null)
        }}
        onKeyDown={(e) => {
          e.stopPropagation()
          if (e.key === 'Enter') accept()
          if (e.key === 'Escape') onCancel()
        }}
      />
      <button className="lx-ok" title="Accept (Enter)" onClick={accept}>
        ✓
      </button>
      <button className="lx-cancel" title="Cancel (Esc)" onClick={onCancel}>
        ✕
      </button>
      <div className={`lx-text-help${error ? ' error' : ''}`}>
        {error ?? 'Type the rung, e.g. XIC(Start)[XIO(Stop),XIC(Run)]OTE(Motor);  Enter to accept, Esc to cancel.'}
      </div>
    </div>
  )
}

function CommentEditor({ initial, onDone }: { initial: string; onDone: (text: string | null) => void }) {
  const [text, setText] = useState(initial)
  return (
    <div className="lx-comment editing" onClick={(e) => e.stopPropagation()}>
      <textarea
        autoFocus
        value={text}
        rows={2}
        aria-label="Rung comment"
        placeholder="What does this rung do?"
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          e.stopPropagation()
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault()
            onDone(text)
          }
          if (e.key === 'Escape') onDone(null)
        }}
        onBlur={() => onDone(text)}
      />
    </div>
  )
}

interface SeriesProps extends StudioLadderProps {
  addr: SeriesAddr
  elements: Element[]
  powerIn: boolean | null
  grow?: boolean
}

function Series(props: SeriesProps) {
  const { addr, elements, trace } = props
  let power = props.powerIn
  const parts: ReactNode[] = []
  // Like a Logix editor, outputs at the end of a rung sit against the right rail.
  const firstOutput = addr.steps.length === 0 ? trailingOutputsStart(elements) : elements.length
  elements.forEach((el, index) => {
    parts.push(<Wire key={`w${index}`} {...props} index={index} power={power} end={index === firstOutput} />)
    const elAddr: ElementAddr = { ...addr, index }
    parts.push(
      el.kind === 'branch' ? (
        <BranchView key={`e${index}`} {...props} addr={elAddr} paths={el.paths} powerIn={power} />
      ) : (
        <InstructionView key={`e${index}`} {...props} addr={elAddr} ins={el} powerIn={power} />
      ),
    )
    power = trace ? (trace[traceKey(elAddr)] ?? false) : null
  })
  parts.push(<Wire key="end" {...props} index={elements.length} power={power} end={firstOutput === elements.length} />)
  return <div className={`lx-series${props.grow ? ' grow' : ''}`}>{parts}</div>
}

const isOutputElement = (el: Element): boolean =>
  el.kind === 'branch'
    ? el.paths.every((p) => p.length > 0 && isOutputElement(p[p.length - 1]))
    : OUTPUT_OPS.has(el.op)

/** Index of the first of the outputs that end a rung (elements.length if none). */
function trailingOutputsStart(elements: Element[]): number {
  let i = elements.length
  while (i > 0 && isOutputElement(elements[i - 1])) i--
  return i
}

function Wire(props: SeriesProps & { index: number; power: boolean | null; end?: boolean }) {
  return (
    <div className={`lx-wire${props.power ? ' powered' : ''}${props.end ? ' end' : ''}`}>
      {props.placing && (
        <button
          className="lx-drop"
          aria-label="Place instruction here"
          title="Place here"
          onClick={(e) => {
            e.stopPropagation()
            props.onPlace(props.addr, props.index)
          }}
        >
          +
        </button>
      )}
    </div>
  )
}

/** Contact and coil drawings. */
export function Glyph({ op, lit = false }: { op: Op; lit?: boolean }) {
  const coil = op === 'OTE' || op === 'OTL' || op === 'OTU' || op === 'RES'
  const wide = op === 'RES'
  const w = wide ? 64 : 44
  const mid = w / 2
  const letter = op === 'OTL' ? 'L' : op === 'OTU' ? 'U' : op === 'RES' ? 'RES' : ''
  const gap = wide ? 18 : 8
  return (
    <svg className={`lx-glyph${lit ? ' lit' : ''}`} width={w} height={24} viewBox={`0 0 ${w} 24`} aria-hidden>
      {lit && <rect className="lx-glow" x={mid - gap - 3} y={1} width={(gap + 3) * 2} height={22} rx={2} />}
      <line x1={0} y1={12} x2={mid - gap} y2={12} />
      <line x1={mid + gap} y1={12} x2={w} y2={12} />
      {coil ? (
        <>
          <path d={`M${mid - gap + 3} 2 Q${mid - gap - 4} 12 ${mid - gap + 3} 22`} fill="none" />
          <path d={`M${mid + gap - 3} 2 Q${mid + gap + 4} 12 ${mid + gap - 3} 22`} fill="none" />
          {letter && (
            <text x={mid} y={16} textAnchor="middle">
              {letter}
            </text>
          )}
        </>
      ) : (
        <>
          <line x1={mid - gap} y1={3} x2={mid - gap} y2={21} />
          <line x1={mid + gap} y1={3} x2={mid + gap} y2={21} />
          {op === 'XIO' && <line x1={mid - gap - 2} y1={21} x2={mid + gap + 2} y2={3} />}
        </>
      )}
    </svg>
  )
}

const stop = (e: SyntheticEvent) => e.stopPropagation()

function InstructionView(props: SeriesProps & { addr: ElementAddr; ins: Instruction; powerIn: boolean | null }) {
  const { ins, addr, values, trace } = props
  if (OPERANDS[ins.op] || PRESET_OPS.has(ins.op)) return <BoxView {...props} />
  const isOutput = OUTPUT_OPS.has(ins.op)
  const value = bit(values, ins.tag)
  const lit = trace ? (isOutput ? props.powerIn === true : ins.op === 'XIC' ? value : !value) : false
  const selected = sameElement(props.selected, addr)
  const desc = props.tags.find((t) => t.name === ins.tag.split('.')[0])?.description

  return (
    <div
      className={`lx-ins${selected ? ' selected' : ''}${ins.tag ? '' : ' missing'}`}
      title={`${ins.op}: ${FRIENDLY_NAMES[ins.op]}`}
      onClick={(e) => {
        e.stopPropagation()
        props.onSelect(addr)
      }}
    >
      <div className="lx-desc">{desc ?? ''}</div>
      <TagPicker value={ins.tag} choices={tagChoices(ins.op, props.tags)} onChange={(t) => props.onSetTag(addr, t)} />
      <div className="lx-alias">{props.aliases.has(ins.tag) ? `<${props.aliases.get(ins.tag)}>` : ''}</div>
      <Glyph op={ins.op} lit={lit} />
      {props.friendlyNames && <div className="lx-friendly">{FRIENDLY_NAMES[ins.op]}</div>}
    </div>
  )
}

function TagPicker({ value, choices, onChange }: { value: string; choices: string[]; onChange: (tag: string) => void }) {
  return (
    <select className="lx-tag" value={value} aria-label="Tag" onClick={stop} onChange={(e) => onChange(e.target.value)}>
      <option value="">?</option>
      {choices.map((name) => (
        <option key={name} value={name}>
          {name}
        </option>
      ))}
      {value && !choices.includes(value) && <option value={value}>{value}</option>}
    </select>
  )
}

const showNumber = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(3))
const isLiteralText = (s: string) => /^-?[\d.]+$/.test(s.trim())

/** Block instructions: timers, counters, math, compares, move, scaling. */
function BoxView(props: SeriesProps & { addr: ElementAddr; ins: Instruction; powerIn: boolean | null }) {
  const { ins, addr, values, trace } = props
  const isOutput = OUTPUT_OPS.has(ins.op)
  const selected = sameElement(props.selected, addr)
  const powerOut = trace ? (trace[traceKey(addr)] ?? false) : false
  const lit = trace ? (isOutput ? props.powerIn === true : powerOut) : false
  const preset = PRESET_OPS.has(ins.op)
  const isTimer = ins.op === 'TON' || ins.op === 'TOF'
  const outs = preset ? (isTimer ? ['EN', 'DN'] : ['CU', 'DN']) : []

  return (
    <div
      className={`lx-boxwrap${selected ? ' selected' : ''}`}
      title={`${ins.op}: ${FRIENDLY_NAMES[ins.op]}`}
      onClick={(e) => {
        e.stopPropagation()
        props.onSelect(addr)
      }}
    >
      <div className={`lx-box${lit ? ' lit' : ''}`}>
        <div className="lx-box-head">
          <span className="lx-box-op">{ins.op}</span>
          {props.friendlyNames && <span className="lx-box-friendly">{FRIENDLY_NAMES[ins.op]}</span>}
        </div>
        <div className="lx-box-title">{BOX_TITLES[ins.op]}</div>
        {preset ? (
          <>
            <div className={`lx-row${ins.tag ? '' : ' missing'}`}>
              <span className="lx-row-name">{isTimer ? 'Timer' : 'Counter'}</span>
              <TagPicker value={ins.tag} choices={tagChoices(ins.op, props.tags)} onChange={(t) => props.onSetTag(addr, t)} />
            </div>
            <label className={`lx-row${ins.preset ? '' : ' missing'}`} onClick={stop}>
              <span className="lx-row-name">Preset</span>
              <input
                type="number"
                min={1}
                step={isTimer ? 100 : 1}
                value={ins.preset ?? ''}
                placeholder="?"
                aria-label={isTimer ? 'Preset in milliseconds' : 'Preset count'}
                title={isTimer ? 'Milliseconds: 5000 = 5 seconds' : 'Count to reach'}
                onChange={(e) => {
                  const n = Number(e.target.value)
                  props.onSetPreset(addr, e.target.value === '' || !(n > 0) ? undefined : Math.round(n))
                }}
              />
            </label>
            <div className="lx-row">
              <span className="lx-row-name">Accum</span>
              <span className="lx-row-value">{ins.tag ? Number(values[`${ins.tag}.ACC`] ?? 0) : 0}</span>
            </div>
          </>
        ) : (
          OPERANDS[ins.op]!.map((spec, i) => {
            const value = ins.operands?.[i] ?? ''
            const live = value && !isLiteralText(value) && trace ? values[value] : undefined
            const listId = `lx-numeric-${spec.dest ? 'dest' : 'src'}`
            return (
              <label key={i} className={`lx-row lx-operand-row${value.trim() ? '' : ' missing'}`} onClick={stop}>
                <span className="lx-row-name">{ROW_NAMES[ins.op]?.[i] ?? spec.label}</span>
                <span className="lx-operand">
                  <input
                    list={listId}
                    value={value}
                    placeholder="?"
                    aria-label={`${ins.op} ${spec.label}`}
                    onChange={(e) => props.onSetOperand(addr, i, e.target.value)}
                  />
                  <span className="lx-row-value">{live !== undefined ? showNumber(Number(live)) : ''}</span>
                </span>
              </label>
            )
          })
        )}
        {outs.length > 0 && (
          <div className="lx-outs">
            {outs.map((b) => {
              const on = !!ins.tag && bit(values, `${ins.tag}.${b}`)
              return (
                <span key={b} className={`lx-out${on ? ' on' : ''}`}>
                  {b}
                </span>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}

/** Datalists for the operand inputs, rendered once per sheet. */
export function OperandLists({ tags }: { tags: IoTag[] }) {
  return (
    <>
      <datalist id="lx-numeric-src">
        {numericChoices(tags, false).map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>
      <datalist id="lx-numeric-dest">
        {numericChoices(tags, true).map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>
    </>
  )
}

function BranchView(props: SeriesProps & { addr: ElementAddr; paths: Element[][] }) {
  const { addr, paths, trace } = props
  const powerOut = trace ? (trace[traceKey(addr)] ?? false) : null
  return (
    <div
      className={`lx-branch${sameElement(props.selected, addr) ? ' selected' : ''}`}
      onClick={(e) => {
        e.stopPropagation()
        props.onSelect(addr)
      }}
    >
      {paths.map((path, p) => (
        <div key={p} className={`lx-path${props.powerIn ? ' powered-in' : ''}${powerOut ? ' powered-out' : ''}`}>
          <Series {...props} addr={{ rung: addr.rung, steps: [...addr.steps, { el: addr.index, path: p }] }} elements={path} grow />
          {path.length === 0 && (
            <button
              className="lx-path-delete"
              title="Remove this empty branch level"
              aria-label="Remove empty branch level"
              onClick={(e) => {
                e.stopPropagation()
                props.onRemovePath(addr, p)
              }}
            >
              ✕
            </button>
          )}
        </div>
      ))}
    </div>
  )
}
