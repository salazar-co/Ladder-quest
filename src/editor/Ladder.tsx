import type { ReactNode } from 'react'
import { FRIENDLY_NAMES, OUTPUT_OPS, type BitOp, type Element, type Instruction, type Program, type TagValues } from '../engine'
import type { PowerTrace } from '../engine'
import type { BenchTag } from './bench'
import { SYMBOLS } from './symbols'
import { sameElement, traceKey, type ElementAddr, type SeriesAddr } from './model'

export interface LadderProps {
  program: Program
  tags: BenchTag[]
  values: TagValues
  /** Power trace from the last scan; null when the program isn't running. */
  trace: PowerTrace | null
  /** Instruction waiting to be placed, if any. Shows the drop spots. */
  placing: BitOp | null
  selected: ElementAddr | null
  problemRungs: Set<number>
  onPlace: (addr: SeriesAddr, index: number) => void
  onSelect: (addr: ElementAddr | null) => void
  onSetTag: (addr: ElementAddr, tag: string) => void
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

function InstructionView(props: LadderProps & { addr: ElementAddr; instruction: Instruction; powerIn: boolean | null }) {
  const { instruction: ins, addr, values, trace } = props
  const isOutput = OUTPUT_OPS.has(ins.op)
  const value = values[ins.tag] ?? false
  // Highlight like a real editor: contacts when their condition is true,
  // outputs when the rung delivers power to them.
  const lit = trace ? (isOutput ? props.powerIn === true : ins.op === 'XIC' ? value : !value) : false
  const choices = props.tags.filter((t) => !isOutput || t.io !== 'input')
  const selected = sameElement(props.selected, addr)

  return (
    <div
      className={`instr${lit ? ' lit' : ''}${selected ? ' selected' : ''}${ins.tag ? '' : ' missing-tag'}`}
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
        {choices.map((t) => (
          <option key={t.name} value={t.name}>
            {t.name}
          </option>
        ))}
      </select>
      <div className="symbol">{SYMBOLS[ins.op]}</div>
      <div className="friendly">{FRIENDLY_NAMES[ins.op]}</div>
      <div className="mnemonic">{ins.op}</div>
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
