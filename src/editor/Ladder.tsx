import type { ReactNode } from 'react'
import {
  FRIENDLY_NAMES,
  OPERANDS,
  OUTPUT_OPS,
  PRESET_OPS,
  bit,
  type Element,
  type Instruction,
  type Op,
  type Program,
  type TagValues,
} from '../engine'
import type { PowerTrace } from '../engine'
import type { IoTag } from '../game/io'
import { SYMBOLS } from './symbols'
import { numericChoices, tagChoices } from './tagChoices'
import { sameElement, traceKey, type ElementAddr, type SeriesAddr } from './model'

export interface LadderProps {
  program: Program
  tags: IoTag[]
  values: TagValues
  /** Power trace from the last scan; null when the program isn't running. */
  trace: PowerTrace | null
  /** Instruction waiting to be placed, if any. Shows the drop spots. */
  placing: Op | null
  selected: ElementAddr | null
  problemRungs: Set<number>
  onPlace: (addr: SeriesAddr, index: number) => void
  onSelect: (addr: ElementAddr | null) => void
  onSetTag: (addr: ElementAddr, tag: string) => void
  onSetPreset: (addr: ElementAddr, preset: number | undefined) => void
  onSetOperand: (addr: ElementAddr, index: number, value: string) => void
  onRemoveRung: (rung: number) => void
  onRemovePath: (branch: ElementAddr, path: number) => void
}

export function Ladder(props: LadderProps) {
  const { program, trace } = props
  return (
    <div className="ladder" onClick={() => props.onSelect(null)}>
      {program.rungs.map((r, i) => (
        <div key={i} className={`rung${props.problemRungs.has(i) ? ' has-problem' : ''}`}>
          <div className="rung-number" title={`Rung ${i}`}>
            {i}
          </div>
          <div className={`rail left${trace ? ' powered' : ''}`} />
          <Series {...props} addr={{ rung: i, steps: [] }} elements={r.elements} powerIn={trace ? true : null} grow />
          <div className="rail right" />
          <button
            className="rung-delete"
            title={`Delete rung ${i}`}
            aria-label={`Delete rung ${i}`}
            onClick={(e) => {
              e.stopPropagation()
              props.onRemoveRung(i)
            }}
          >
            ✕
          </button>
        </div>
      ))}
    </div>
  )
}

interface SeriesProps extends LadderProps {
  addr: SeriesAddr
  elements: Element[]
  /** Power entering this series, or null when not running. */
  powerIn: boolean | null
  grow?: boolean
}

function Series(props: SeriesProps) {
  const { addr, elements, trace } = props
  let power = props.powerIn
  const parts: ReactNode[] = []

  elements.forEach((el, index) => {
    parts.push(<Slot key={`s${index}`} {...props} index={index} power={power} />)
    const elAddr: ElementAddr = { ...addr, index }
    const powerIn = power
    parts.push(
      el.kind === 'branch' ? (
        <BranchView key={`e${index}`} {...props} addr={elAddr} branch={el.paths} powerIn={powerIn} />
      ) : (
        <InstructionView key={`e${index}`} {...props} addr={elAddr} instruction={el} powerIn={powerIn} />
      ),
    )
    power = trace ? (trace[traceKey(elAddr)] ?? false) : null
  })
  parts.push(<Slot key="end" {...props} index={elements.length} power={power} end />)

  return <div className={`series${props.grow ? ' grow' : ''}`}>{parts}</div>
}

function Slot(props: SeriesProps & { index: number; power: boolean | null; end?: boolean }) {
  const { placing, addr, index, power } = props
  return (
    <div className={`wire${power ? ' powered' : ''}${props.end ? ' end' : ''}`}>
      {placing && (
        <button
          className="drop"
          aria-label="Place instruction here"
          title="Place here"
          onClick={(e) => {
            e.stopPropagation()
            props.onPlace(addr, index)
          }}
        >
          +
        </button>
      )}
    </div>
  )
}

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`

function InstructionView(props: LadderProps & { addr: ElementAddr; instruction: Instruction; powerIn: boolean | null }) {
  if (OPERANDS[props.instruction.op]) return <NumericView {...props} />
  const { instruction: ins, addr, values, trace } = props
  const isOutput = OUTPUT_OPS.has(ins.op)
  const value = bit(values, ins.tag)
  // Highlight like a real editor: contacts when their condition is true,
  // outputs when the rung delivers power to them.
  const lit = trace ? (isOutput ? props.powerIn === true : ins.op === 'XIC' ? value : !value) : false
  const choices = tagChoices(ins.op, props.tags)
  const selected = sameElement(props.selected, addr)
  const isTimer = ins.op === 'TON' || ins.op === 'TOF'
  const acc = Number(values[`${ins.tag}.ACC`] ?? 0)

  return (
    <div
      className={`instr${lit ? ' lit' : ''}${selected ? ' selected' : ''}${ins.tag ? '' : ' missing-tag'}${PRESET_OPS.has(ins.op) ? ' block' : ''}`}
      onClick={(e) => {
        e.stopPropagation()
        props.onSelect(addr)
      }}
    >
      <select
        className="tag-pick"
        value={ins.tag}
        aria-label="Tag"
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => props.onSetTag(addr, e.target.value)}
      >
        <option value="">Pick a tag…</option>
        {choices.map((name) => (
          <option key={name} value={name}>
            {name}
          </option>
        ))}
      </select>
      <div className="symbol">{SYMBOLS[ins.op]}</div>
      <div className="friendly">{FRIENDLY_NAMES[ins.op]}</div>
      <div className="mnemonic">{ins.op}</div>
      {PRESET_OPS.has(ins.op) && (
        <label className={`preset${ins.preset ? '' : ' missing'}`} onClick={(e) => e.stopPropagation()}>
          {isTimer ? 'Time' : 'Count to'}
          <input
            type="number"
            min={isTimer ? 0.1 : 1}
            step={isTimer ? 0.1 : 1}
            value={ins.preset ? (isTimer ? ins.preset / 1000 : ins.preset) : ''}
            placeholder={isTimer ? 'sec' : '#'}
            aria-label={isTimer ? 'Preset in seconds' : 'Preset count'}
            onChange={(e) => {
              const n = Number(e.target.value)
              props.onSetPreset(addr, e.target.value === '' || !(n > 0) ? undefined : isTimer ? Math.round(n * 1000) : Math.round(n))
            }}
          />
          {isTimer && 's'}
        </label>
      )}
      {PRESET_OPS.has(ins.op) && ins.tag && ins.preset ? (
        <div className="acc" aria-label="Accumulated value">
          <div className="acc-bar">
            <div style={{ width: `${Math.min(100, (acc / ins.preset) * 100)}%` }} />
          </div>
          {isTimer ? `${seconds(acc)} / ${seconds(ins.preset)}` : `${acc} / ${ins.preset}`}
          {bit(values, `${ins.tag}.DN`) && <span className="dn">DN</span>}
        </div>
      ) : null}
    </div>
  )
}

const showNumber = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(2))

/** Box instructions with operands: math, move, compares and scaling. */
function NumericView(props: LadderProps & { addr: ElementAddr; instruction: Instruction; powerIn: boolean | null }) {
  const { instruction: ins, addr, values, trace } = props
  const specs = OPERANDS[ins.op]!
  const isOutput = OUTPUT_OPS.has(ins.op)
  const selected = sameElement(props.selected, addr)
  const powerOut = trace ? (trace[traceKey(addr)] ?? false) : false
  const lit = trace ? (isOutput ? props.powerIn === true : powerOut) : false
  const listId = (dest: boolean) => `numeric-${dest ? 'dest' : 'src'}`

  return (
    <div
      className={`instr block numeric${lit ? ' lit' : ''}${selected ? ' selected' : ''}`}
      onClick={(e) => {
        e.stopPropagation()
        props.onSelect(addr)
      }}
    >
      <div className="symbol">{SYMBOLS[ins.op]}</div>
      <div className="friendly">{FRIENDLY_NAMES[ins.op]}</div>
      <div className="mnemonic">{ins.op}</div>
      <datalist id={listId(false)}>
        {numericChoices(props.tags, false).map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>
      <datalist id={listId(true)}>
        {numericChoices(props.tags, true).map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>
      <div className="operands">
        {specs.map((spec, i) => {
          const value = ins.operands?.[i] ?? ''
          const live = value && !/^-?[\d.]+$/.test(value.trim()) && trace ? values[value] : undefined
          return (
            <label key={i} className={`operand${value.trim() ? '' : ' missing'}`} onClick={(e) => e.stopPropagation()}>
              <span className="operand-label">{spec.label}</span>
              <input
                list={listId(!!spec.dest)}
                value={value}
                placeholder={spec.dest ? 'tag' : 'tag or #'}
                aria-label={`${ins.op} ${spec.label}`}
                onChange={(e) => props.onSetOperand(addr, i, e.target.value)}
              />
              {live !== undefined && <span className="operand-live">{showNumber(Number(live))}</span>}
            </label>
          )
        })}
      </div>
    </div>
  )
}

function BranchView(props: SeriesProps & { addr: ElementAddr; branch: Element[][] }) {
  const { addr, branch, trace } = props
  const powerOut = trace ? (trace[traceKey(addr)] ?? false) : null
  return (
    <div
      className={`branch${sameElement(props.selected, addr) ? ' selected' : ''}`}
      onClick={(e) => {
        e.stopPropagation()
        props.onSelect(addr)
      }}
    >
      {branch.map((path, p) => (
        <div key={p} className={`branch-path${props.powerIn ? ' powered-in' : ''}${powerOut ? ' powered-out' : ''}`}>
          <Series {...props} addr={{ rung: addr.rung, steps: [...addr.steps, { el: addr.index, path: p }] }} elements={path} grow />
          {path.length === 0 && (
            <button
              className="path-delete"
              title="Remove this empty path"
              aria-label="Remove empty branch path"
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
