import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { SCAN_TIME_MS, bit, scan, type PowerTrace, type TagValues } from '../engine'
import { Ladder } from '../editor/Ladder'
import { tagValueText } from '../editor/tagText'
import { inputsFrom, integerTags, type ControlState, type PlantState } from '../game/io'
import { MachineView } from '../game/MachineView'
import { KINDS, KIND_ORDER, type HmiKind, type HmiObject, type HmiPlay, type HmiProject, type Security } from './types'

/** Samples kept for trends: 15 s at one per scan. */
const TREND_SAMPLES = 150

interface Props {
  play: HmiPlay
  project: HmiProject
  onProjectChange: (project: HmiProject) => void
  actions?: ReactNode
}

const newId = () => `o${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

/** Screen builder + live controller + machine, for the HMI track. */
export function HmiWorkbench({ play, project, onProjectChange, actions }: Props) {
  const { tags, plant, initial, program } = play
  const [values, setValues] = useState<TagValues>(() => ({ ...initial }))
  const [trace, setTrace] = useState<PowerTrace | null>(null)
  const [machine, setMachine] = useState<PlantState>(plant?.initial ?? {})
  const [running, setRunning] = useState(false)
  const [controls, setControls] = useState<ControlState>({ held: new Set(), switches: {} })
  const [writes, setWrites] = useState<TagValues>({})
  const [history, setHistory] = useState<Record<string, number[]>>({})
  const [screenName, setScreenName] = useState(project.screens[0].name)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [user, setUser] = useState<Security>('operator')

  const screen = project.screens.find((s) => s.name === screenName) ?? project.screens[0]
  const selected = screen.objects.find((o) => o.id === selectedId)
  const ints = useMemo(() => integerTags(tags), [tags])
  const inputs = useMemo(() => inputsFrom(tags, controls), [tags, controls])
  const trendTags = useMemo(
    () => [...new Set(project.screens.flatMap((s) => s.objects.filter((o) => o.kind === 'trend').map((o) => o.tag)))],
    [project],
  )

  const live = useRef({ inputs, writes, values, machine, trendTags })
  useEffect(() => {
    live.current = { inputs, writes, values, machine, trendTags }
  }, [inputs, writes, values, machine, trendTags])

  const doScan = () => {
    const { inputs, writes, values, machine, trendTags } = live.current
    const sensors = plant?.sensors(machine) ?? {}
    const result = scan(program, values, { ...inputs, ...sensors, ...writes }, SCAN_TIME_MS, ints)
    const nextMachine = plant ? plant.step(machine, result.tags, SCAN_TIME_MS) : machine
    live.current.values = result.tags
    live.current.machine = nextMachine
    setValues(result.tags)
    setTrace(result.trace)
    setMachine(nextMachine)
    if (trendTags.length > 0)
      setHistory((h) => {
        const next: Record<string, number[]> = {}
        for (const t of trendTags) next[t] = [...(h[t] ?? []), Number(result.tags[t] ?? 0)].slice(-TREND_SAMPLES)
        return next
      })
  }
  const scanRef = useRef(doScan)
  useEffect(() => {
    scanRef.current = doScan
  })
  useEffect(() => {
    if (!running) return
    const id = setInterval(() => scanRef.current(), SCAN_TIME_MS)
    return () => clearInterval(id)
  }, [running])

  const reset = () => {
    setRunning(false)
    setValues({ ...initial })
    setTrace(null)
    setMachine(plant?.initial ?? {})
    setWrites({})
    setHistory({})
  }

  const write = (tag: string, value: boolean | number) => setWrites((w) => ({ ...w, [tag]: value }))

  /* ----------------------------- editing helpers ---------------------------- */

  const updateScreen = (name: string, fn: (objects: HmiObject[]) => HmiObject[]) =>
    onProjectChange({ screens: project.screens.map((s) => (s.name === name ? { ...s, objects: fn(s.objects) } : s)) })

  const add = (kind: HmiKind) => {
    const obj: HmiObject = { id: newId(), kind, tag: '', label: KINDS[kind].name }
    if (kind === 'bar' || kind === 'trend') Object.assign(obj, { min: 0, max: 100 })
    if (kind === 'indicator') obj.color = 'green'
    if (kind === 'nav') obj.target = project.screens.find((s) => s.name !== screen.name)?.name
    updateScreen(screen.name, (objs) => [...objs, obj])
    setSelectedId(obj.id)
  }

  const change = (patch: Partial<HmiObject>) => selected && updateScreen(screen.name, (objs) => objs.map((o) => (o.id === selected.id ? { ...o, ...patch } : o)))

  const move = (delta: number) =>
    selected &&
    updateScreen(screen.name, (objs) => {
      const i = objs.findIndex((o) => o.id === selected.id)
      const j = i + delta
      if (j < 0 || j >= objs.length) return objs
      const next = [...objs]
      ;[next[i], next[j]] = [next[j], next[i]]
      return next
    })

  const moveToScreen = (target: string) => {
    if (!selected || target === screen.name) return
    onProjectChange({
      screens: project.screens.map((s) => {
        if (s.name === screen.name) return { ...s, objects: s.objects.filter((o) => o.id !== selected.id) }
        if (s.name === target) return { ...s, objects: [...s.objects, selected] }
        return s
      }),
    })
    setScreenName(target)
  }

  const remove = () => {
    if (!selected) return
    updateScreen(screen.name, (objs) => objs.filter((o) => o.id !== selected.id))
    setSelectedId(null)
  }

  return (
    <div className="bench hmi-bench">
      {!running && (
        <div className="toolbar">
          <div className="palette" role="toolbar" aria-label="Screen objects">
            {KIND_ORDER.filter((k) => k !== 'nav' || project.screens.length > 1).map((k) => (
              <button key={k} className="tool hmi-tool" title={KINDS[k].help} onClick={() => add(k)}>
                <span className="symbol">{ICONS[k]}</span>
                <span className="friendly">{KINDS[k].name}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      <p className="hint">
        {running
          ? 'Your screen is live. Use it like an operator would. Press Stop to go back to editing.'
          : 'Click an object above to add it to the screen. Click an object on the screen to change its settings. Press Run to try it.'}
      </p>

      <div className="hmi-layout">
        <div className="hmi-frame">
          <div className="hmi-titlebar">
            <div className="hmi-tabs" role="tablist">
              {project.screens.map((s) => (
                <button key={s.name} role="tab" aria-selected={s.name === screen.name} className={s.name === screen.name ? 'active' : ''} onClick={() => setScreenName(s.name)}>
                  {s.name}
                </button>
              ))}
            </div>
            {running && project.screens.some((s) => s.objects.some((o) => o.security === 'maintenance')) && (
              <label className="hmi-user">
                Logged in as{' '}
                <select value={user} onChange={(e) => setUser(e.target.value as Security)}>
                  <option value="operator">Operator</option>
                  <option value="maintenance">Maintenance</option>
                </select>
              </label>
            )}
          </div>
          <div className="hmi-screen" onClick={() => setSelectedId(null)}>
            {screen.objects.length === 0 && <p className="hmi-empty">This screen is empty. Add objects from the palette.</p>}
            {screen.objects.map((obj) => (
              <HmiObjectView
                key={obj.id}
                obj={obj}
                values={values}
                writes={writes}
                history={history[obj.tag] ?? []}
                live={running}
                locked={running && obj.security === 'maintenance' && user !== 'maintenance'}
                selected={!running && obj.id === selectedId}
                onSelect={() => setSelectedId(obj.id)}
                onWrite={write}
                onNavigate={(name) => setScreenName(name)}
              />
            ))}
          </div>
        </div>

        {!running && selected && (
          <Properties
            obj={selected}
            play={play}
            project={project}
            screen={screen.name}
            onChange={change}
            onMove={move}
            onMoveToScreen={moveToScreen}
            onRemove={remove}
          />
        )}
      </div>

      <div className="run">
        <button className="primary" onClick={() => setRunning(!running)}>
          {running ? '■ Stop' : '▶ Run'}
        </button>
        <button onClick={reset} title="Stop, clear every tag and reset the machine">
          Reset
        </button>
        <span className={`status${running ? ' on' : ''}`}>{running ? 'Running' : 'Stopped'}</span>
        <span className="run-spacer" />
        {actions}
      </div>

      <div className="controls">
        <div className="panel">
          <h3>Machine</h3>
          <MachineView
            devices={play.devices}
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
        </div>
        <div className="panel">
          <h3>Tags</h3>
          <table className="tags">
            <tbody>
              {tags.map((t) => (
                <tr key={t.name}>
                  <td>
                    <span className={`lamp${t.type === 'BOOL' && bit(values, t.name) ? ' on' : ''}`} aria-hidden />
                  </td>
                  <td className="tag-name">{t.name}</td>
                  <td className="tag-value">{tagValueText(t, values)}</td>
                  <td className="tag-desc">{t.description}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <details className="hmi-program" open>
        <summary>Controller program (already written, read only)</summary>
        <div className="readonly">
          <Ladder
            program={program}
            tags={tags}
            values={values}
            trace={trace}
            placing={null}
            selected={null}
            problemRungs={new Set()}
            onPlace={noop}
            onSelect={noop}
            onSetTag={noop}
            onSetPreset={noop}
            onSetOperand={noop}
            onRemoveRung={noop}
            onRemovePath={noop}
          />
        </div>
      </details>
    </div>
  )
}

const noop = () => {}

const ICONS: Record<HmiKind, string> = {
  button: '◉',
  toggle: '⏻',
  indicator: '●',
  numeric: '123',
  entry: '✎',
  bar: '▮',
  trend: '〰',
  alarm: '⚠',
  nav: '→',
}

/* ------------------------------ screen objects ------------------------------ */

interface ObjectProps {
  obj: HmiObject
  values: TagValues
  writes: TagValues
  history: number[]
  live: boolean
  locked: boolean
  selected: boolean
  onSelect: () => void
  onWrite: (tag: string, value: boolean | number) => void
  onNavigate: (screen: string) => void
}

function HmiObjectView(props: ObjectProps) {
  const { obj, values, live, locked, selected } = props
  const value = values[obj.tag]
  const unit = obj.unit ? ` ${obj.unit}` : ''
  const cls = `hmi-obj hmi-${obj.kind}${selected ? ' selected' : ''}${locked ? ' locked' : ''}`
  const select = (e: React.MouseEvent) => {
    e.stopPropagation()
    if (!live) props.onSelect()
  }
  const canUse = live && !locked
  const tagNote = obj.kind === 'nav' ? `→ ${obj.target ?? '?'}` : obj.tag || 'no tag'

  let body: ReactNode
  switch (obj.kind) {
    case 'button':
      body = (
        <button
          className="hmi-btn"
          disabled={!canUse}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId)
            props.onWrite(obj.tag, true)
          }}
          onPointerUp={() => props.onWrite(obj.tag, false)}
          onPointerCancel={() => props.onWrite(obj.tag, false)}
        >
          {obj.label}
        </button>
      )
      break
    case 'toggle': {
      const on = bit(values, obj.tag)
      body = (
        <button className={`hmi-btn hmi-toggle-btn${on ? ' on' : ''}`} disabled={!canUse} aria-pressed={on} onClick={() => props.onWrite(obj.tag, !bit(props.writes, obj.tag))}>
          {obj.label}: {on ? 'ON' : 'OFF'}
        </button>
      )
      break
    }
    case 'indicator':
      body = (
        <>
          <span className={`hmi-light ${obj.color ?? 'green'}${bit(values, obj.tag) ? ' on' : ''}`} aria-hidden />
          <span className="hmi-label">{obj.label}</span>
        </>
      )
      break
    case 'numeric':
      body = (
        <>
          <span className="hmi-label">{obj.label}</span>
          <span className="hmi-value">{formatNumber(value)}{unit}</span>
        </>
      )
      break
    case 'entry':
      body = <EntryBody {...props} />
      break
    case 'bar': {
      const min = obj.min ?? 0
      const max = obj.max ?? 100
      const pct = Math.max(0, Math.min(1, (Number(value ?? 0) - min) / (max - min || 1)))
      body = (
        <>
          <span className="hmi-label">{obj.label}</span>
          <span className="hmi-bar-track">
            <span className="hmi-bar-fill" style={{ height: `${pct * 100}%` }} />
          </span>
          <span className="hmi-sub">{formatNumber(value)}{unit}</span>
        </>
      )
      break
    }
    case 'trend':
      body = <Trend obj={obj} history={props.history} />
      break
    case 'alarm': {
      const active = bit(values, obj.tag)
      body = (
        <div className={`hmi-alarm-box${active ? ' active' : ''}`}>
          <span className="hmi-alarm-icon">⚠</span>
          <span>{active ? obj.message || obj.label : `${obj.label}: OK`}</span>
        </div>
      )
      break
    }
    case 'nav':
      body = (
        <button className="hmi-btn hmi-nav-btn" disabled={!live} onClick={() => obj.target && props.onNavigate(obj.target)}>
          {obj.label} →
        </button>
      )
      break
  }

  return (
    <div className={cls} onClick={select} title={live ? undefined : 'Click to change its settings'}>
      {body}
      {locked && <span className="hmi-lock">🔒 Maintenance</span>}
      {!live && <span className="hmi-tagnote">{tagNote}</span>}
    </div>
  )
}

function EntryBody({ obj, values, live, locked, onWrite }: ObjectProps) {
  const [draft, setDraft] = useState('')
  const [error, setError] = useState('')
  const commit = () => {
    if (draft.trim() === '') return
    const n = Number(draft)
    if (Number.isNaN(n)) return setError('Not a number')
    if ((obj.min !== undefined && n < obj.min) || (obj.max !== undefined && n > obj.max))
      return setError(`Must be ${obj.min ?? '…'} to ${obj.max ?? '…'}`)
    setError('')
    setDraft('')
    onWrite(obj.tag, n)
  }
  return (
    <>
      <span className="hmi-label">{obj.label}</span>
      <span className="hmi-value">
        {formatNumber(values[obj.tag])}
        {obj.unit ? ` ${obj.unit}` : ''}
      </span>
      <input
        className="hmi-input"
        type="number"
        placeholder="New value"
        value={draft}
        disabled={!live || locked}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && commit()}
        onBlur={commit}
        aria-label={`${obj.label} new value`}
      />
      {error && <span className="hmi-error">{error}</span>}
    </>
  )
}

function Trend({ obj, history }: { obj: HmiObject; history: number[] }) {
  const min = obj.min ?? 0
  const max = obj.max ?? 100
  const w = 240
  const h = 80
  const pts = history.map((v, i) => {
    const x = (i / (TREND_SAMPLES - 1)) * w
    const y = h - Math.max(0, Math.min(1, (v - min) / (max - min || 1))) * h
    return `${x.toFixed(1)},${y.toFixed(1)}`
  })
  return (
    <>
      <span className="hmi-label">
        {obj.label} ({min} to {max}
        {obj.unit ? ` ${obj.unit}` : ''})
      </span>
      <svg className="hmi-trend-svg" viewBox={`0 0 ${w} ${h}`} width={w} height={h} role="img" aria-label={`Trend of ${obj.tag}`}>
        <rect x="0" y="0" width={w} height={h} className="hmi-trend-bg" />
        {pts.length > 1 && <polyline points={pts.join(' ')} className="hmi-trend-line" />}
      </svg>
      <span className="hmi-sub">{history.length ? `${formatNumber(history.at(-1))}${obj.unit ? ` ${obj.unit}` : ''}` : 'Run to record'}</span>
    </>
  )
}

const formatNumber = (v: unknown) => {
  const n = Number(v ?? 0)
  return Number.isInteger(n) ? String(n) : n.toFixed(1)
}

/* -------------------------------- properties -------------------------------- */

interface PropertiesProps {
  obj: HmiObject
  play: HmiPlay
  project: HmiProject
  screen: string
  onChange: (patch: Partial<HmiObject>) => void
  onMove: (delta: number) => void
  onMoveToScreen: (screen: string) => void
  onRemove: () => void
}

function Properties({ obj, play, project, screen, onChange, onMove, onMoveToScreen, onRemove }: PropertiesProps) {
  const info = KINDS[obj.kind]
  const choices = play.tags.filter((t) => info.types.includes(t.type))
  const numberField = (key: 'min' | 'max', label: string) => (
    <label>
      {label}
      <input
        type="number"
        value={obj[key] ?? ''}
        onChange={(e) => onChange({ [key]: e.target.value === '' ? undefined : Number(e.target.value) })}
      />
    </label>
  )
  return (
    <div className="panel hmi-props" aria-label="Object settings">
      <h3>{info.name}</h3>
      <p className="hmi-help">{info.help}</p>
      <label>
        Label
        <input value={obj.label} onChange={(e) => onChange({ label: e.target.value })} />
      </label>
      {obj.kind !== 'nav' && (
        <label>
          Tag
          <select value={obj.tag} onChange={(e) => onChange({ tag: e.target.value })}>
            <option value="">Pick a tag…</option>
            {choices.map((t) => (
              <option key={t.name} value={t.name}>
                {t.name} ({t.io === 'internal' ? 'internal' : t.io}, {t.type})
              </option>
            ))}
          </select>
        </label>
      )}
      {obj.kind === 'indicator' && (
        <label>
          Colour
          <select value={obj.color ?? 'green'} onChange={(e) => onChange({ color: e.target.value as HmiObject['color'] })}>
            <option value="green">Green</option>
            <option value="red">Red</option>
            <option value="amber">Amber</option>
          </select>
        </label>
      )}
      {(obj.kind === 'entry' || obj.kind === 'bar' || obj.kind === 'trend') && (
        <div className="hmi-row">
          {numberField('min', obj.kind === 'entry' ? 'Minimum' : 'Min')}
          {numberField('max', obj.kind === 'entry' ? 'Maximum' : 'Max')}
        </div>
      )}
      {(obj.kind === 'numeric' || obj.kind === 'entry' || obj.kind === 'bar' || obj.kind === 'trend') && (
        <label>
          Unit
          <input value={obj.unit ?? ''} placeholder="e.g. %, psi" onChange={(e) => onChange({ unit: e.target.value || undefined })} />
        </label>
      )}
      {obj.kind === 'alarm' && (
        <label>
          Message
          <input value={obj.message ?? ''} placeholder="What happened, and what to check" onChange={(e) => onChange({ message: e.target.value })} />
        </label>
      )}
      {obj.kind === 'nav' && (
        <label>
          Opens screen
          <select value={obj.target ?? ''} onChange={(e) => onChange({ target: e.target.value || undefined })}>
            <option value="">Pick a screen…</option>
            {project.screens.map((s) => (
              <option key={s.name} value={s.name}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {(info.writes || obj.kind === 'nav') && (
        <label>
          Security
          <select value={obj.security ?? 'operator'} onChange={(e) => onChange({ security: e.target.value as Security })}>
            <option value="operator">Operator (anyone)</option>
            <option value="maintenance">Maintenance only</option>
          </select>
        </label>
      )}
      {project.screens.length > 1 && (
        <label>
          Screen
          <select value={screen} onChange={(e) => onMoveToScreen(e.target.value)}>
            {project.screens.map((s) => (
              <option key={s.name} value={s.name}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="hmi-row">
        <button onClick={() => onMove(-1)} title="Move earlier on the screen">
          ← Move
        </button>
        <button onClick={() => onMove(1)} title="Move later on the screen">
          Move →
        </button>
        <button onClick={onRemove}>Delete</button>
      </div>
    </div>
  )
}
