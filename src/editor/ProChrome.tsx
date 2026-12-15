import { useState, type MouseEvent, type ReactNode } from 'react'
import { STATUS_BITS, bit, type TagValues } from '../engine'
import type { ControlState, Device, IoTag, PlantState } from '../game/io'
import { MachineView } from '../game/MachineView'
import { setEditorPrefs, useEditorPrefs } from './editorStyle'
import { aliasMap, ioModules, type IoModule } from './ioMap'
import './studio.css'

/**
 * Window parts shared by the pro editors (ladder and structured text): title
 * bar, controller status, organizer with I/O configuration, errors pane,
 * status bar and the tag monitor.
 */

export function ProTitleBar({ routine, dirty, labels = true }: { routine: string; dirty: boolean; labels?: boolean }) {
  const prefs = useEditorPrefs()
  return (
    <div className="lx-titlebar">
      <span className="lx-title-icon" aria-hidden />
      Ladder Quest Logix · MainProgram - {routine}
      {dirty ? '*' : ''}
      <span className="lx-title-spacer" />
      {labels && (
        <label className="lx-check" title="Show the beginner name under each instruction">
          <input type="checkbox" checked={prefs.friendlyNames} onChange={(e) => setEditorPrefs({ friendlyNames: e.target.checked })} />
          Beginner labels
        </label>
      )}
      <button className="lx-flat" onClick={() => setEditorPrefs({ style: 'friendly' })} title="Go back to the beginner editor">
        Beginner editor
      </button>
    </div>
  )
}

interface StatusProps {
  isRunning: boolean
  errorCount: number
  canRun: boolean
  onMode: (run: boolean) => void
  onStep: () => void
  onReset: () => void
}

export function ControllerStatus({ isRunning, errorCount, canRun, onMode, onStep, onReset }: StatusProps) {
  return (
    <div className="lx-ctrl">
      <div className={`lx-mode${isRunning ? ' run' : ''}`}>
        <select value={isRunning ? 'run' : 'prog'} aria-label="Controller mode" onChange={(e) => onMode(e.target.value === 'run')}>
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
        <span>{errorCount ? `${errorCount} Error${errorCount === 1 ? '' : 's'}` : 'No Errors'}</span>
        <span className="lx-ctrl-path">Path: SIM\Backplane\0</span>
      </div>
      <div className="lx-ctrl-buttons">
        <button onClick={() => onMode(!isRunning)} className={isRunning ? 'lx-stop' : 'lx-run'} title="Switch between Run and Program mode">
          {isRunning ? '■ Program' : '▶ Run'}
        </button>
        <button disabled={!canRun || isRunning} onClick={onStep} title="Run exactly one scan, then stop">
          Step scan
        </button>
        <button onClick={onReset} title="Go to Program mode, set every tag back to its start value and reset the machine">
          Reset
        </button>
      </div>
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

export function Organizer({ tags, values, routine, kind }: { tags: IoTag[]; values: TagValues; routine: string; kind: 'ladder' | 'st' }) {
  const modules = ioModules(tags)
  return (
    <nav className="lx-organizer" aria-label="Controller organizer">
      <div className="lx-pane-title">Controller Organizer</div>
      <ul>
        <li>
          <span className="lx-node lx-ico-folder">Controller LadderQuest</span>
          <ul>
            <li>
              <a className="lx-node lx-ico-tags" href="#lx-tags" onClick={(e) => scrollToId(e, 'lx-tags')}>
                Controller Tags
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
        <li>
          <span className="lx-node lx-ico-folder">Tasks</span>
          <ul>
            <li>
              <span className="lx-node lx-ico-task">MainTask</span>
              <ul>
                <li>
                  <span className="lx-node lx-ico-program">MainProgram</span>
                  <ul>
                    <li>
                      <span className="lx-node lx-ico-tags">Parameters and Local Tags</span>
                    </li>
                    <li>
                      <span className={`lx-node ${kind === 'st' ? 'lx-ico-st' : 'lx-ico-routine'} current`}>{routine}</span>
                    </li>
                  </ul>
                </li>
              </ul>
            </li>
          </ul>
        </li>
        <li>
          <span className="lx-node lx-ico-folder">I/O Configuration</span>
          <ul>
            <li>
              <span className="lx-node lx-ico-chassis">Backplane, 10-Slot Chassis</span>
              <ul>
                <li>
                  <span className="lx-node lx-ico-module">[0] Controller LadderQuest</span>
                </li>
                {modules.map((m) => (
                  <ModuleNode key={m.slot} module={m} values={values} />
                ))}
              </ul>
            </li>
          </ul>
        </li>
      </ul>
    </nav>
  )
}

function ModuleNode({ module: m, values }: { module: IoModule; values: TagValues }) {
  const [open, setOpen] = useState(true)
  const digital = m.kind === 'DI' || m.kind === 'DO'
  return (
    <li>
      <button className="lx-node lx-ico-module lx-node-button" aria-expanded={open} onClick={() => setOpen(!open)} title={`${m.base}: click to show or hide its points`}>
        <span className="lx-twisty">{open ? '▾' : '▸'}</span>[{m.slot}] {m.name}
      </button>
      {open && (
        <ul className="lx-points">
          {m.points.map((p) => (
            <li key={p.address} title={`${p.tag.name} is an alias for ${p.address}`}>
              {digital ? (
                <span className={`lx-point-led${bit(values, p.tag.name) ? ' on' : ''}`} aria-hidden />
              ) : (
                <span className="lx-point-val">{formatNumber(Number(values[p.tag.name] ?? 0), p.tag.type === 'DINT')}</span>
              )}
              <span className="lx-point-addr">{p.member}</span>
              <span className="lx-point-tag">{p.tag.name}</span>
            </li>
          ))}
        </ul>
      )}
    </li>
  )
}

function scrollToId(e: MouseEvent, id: string) {
  e.preventDefault()
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
}

export function ErrorsPane({
  errors,
  okText,
  modeError,
}: {
  errors: { text: string; onClick?: () => void }[]
  okText: string
  modeError: string | null
}) {
  return (
    <div className={`lx-errors${errors.length || modeError ? ' bad' : ''}`} aria-live="polite">
      <div className="lx-pane-title">Errors</div>
      {modeError && <div className="lx-error-line">{modeError}</div>}
      {errors.length === 0 ? (
        <div className="lx-ok-line">{okText}</div>
      ) : (
        errors.map((e, i) =>
          e.onClick ? (
            <button key={i} className="lx-error-line" onClick={e.onClick}>
              {e.text}
            </button>
          ) : (
            <div key={i} className="lx-error-line">
              {e.text}
            </div>
          ),
        )
      )}
    </div>
  )
}

export function StatusBar({ hint, right }: { hint: ReactNode; right: string[] }) {
  return (
    <div className="lx-statusbar">
      <span>{hint}</span>
      <span className="lx-title-spacer" />
      {right.map((r) => (
        <span key={r}>{r}</span>
      ))}
    </div>
  )
}

/** Tag monitor and machine, under the editor window. */
export function ProBottom(props: {
  tags: IoTag[]
  values: TagValues
  devices: Device[]
  controls: ControlState
  machine: PlantState
  isRunning: boolean
  onPress: (tag: string, down: boolean) => void
  onSwitch: (tag: string, on: boolean | number) => void
}) {
  return (
    <div className="lx-bottom">
      <div className="panel lx-machine">
        <h3>Machine</h3>
        <MachineView
          devices={props.devices}
          controls={props.controls}
          values={props.values}
          machine={props.machine}
          onPress={props.onPress}
          onSwitch={props.onSwitch}
        />
        {!props.isRunning && <p className="panel-note">Switch the controller to Rem Run so it reads the inputs and drives the outputs.</p>}
      </div>
      <div className="lx-panel" id="lx-tags">
        <div className="lx-pane-title">Monitor Tags · Controller Tags</div>
        <TagMonitor tags={props.tags} values={props.values} />
      </div>
    </div>
  )
}

const usage = (t: IoTag) => (t.io === 'input' ? 'Input' : t.io === 'output' ? 'Output' : 'Local')
const formatNumber = (v: number, int: boolean) => (int ? String(Math.round(v)) : v.toFixed(3))

function monitorValue(t: IoTag, values: TagValues): string {
  if (t.type === 'BOOL') return bit(values, t.name) ? '1' : '0'
  if (t.type === 'DINT') return formatNumber(Number(values[t.name] ?? 0), true)
  if (t.type === 'REAL') return formatNumber(Number(values[t.name] ?? 0), false)
  return '{...}'
}

/** Tag monitor grid. Timers, counters and module tags expand to show their members. */
export function TagMonitor({ tags, values }: { tags: IoTag[]; values: TagValues }) {
  const [open, setOpen] = useState<Set<string>>(new Set())
  const aliases = aliasMap(tags)
  const modules = ioModules(tags)
  const toggle = (name: string) =>
    setOpen((prev) => {
      const next = new Set(prev)
      if (next.has(name)) next.delete(name)
      else next.add(name)
      return next
    })
  const expander = (name: string) => (
    <button className="lx-expand" onClick={() => toggle(name)} aria-expanded={open.has(name)} aria-label={`${open.has(name) ? 'Collapse' : 'Expand'} ${name}`}>
      {open.has(name) ? '−' : '+'}
    </button>
  )

  return (
    <table className="lx-monitor">
      <thead>
        <tr>
          <th>Name</th>
          <th>Value</th>
          <th>Style</th>
          <th>Data Type</th>
          <th>Alias For</th>
          <th>Usage</th>
          <th>Description</th>
        </tr>
      </thead>
      <tbody>
        {tags.flatMap((t) => {
          const struct = t.type === 'TIMER' || t.type === 'COUNTER'
          const rows = [
            <tr key={t.name} className={t.type === 'BOOL' && bit(values, t.name) ? 'on' : ''}>
              <td className="lx-mon-name">
                {struct ? expander(t.name) : <span className="lx-expand-pad" />}
                {t.name}
              </td>
              <td className="lx-mon-value">{monitorValue(t, values)}</td>
              <td>{struct ? '' : t.type === 'REAL' ? 'Float' : 'Decimal'}</td>
              <td>{t.type}</td>
              <td className="lx-mon-alias">{aliases.get(t.name) ?? ''}</td>
              <td>{usage(t)}</td>
              <td className="lx-mon-desc">{t.description}</td>
            </tr>,
          ]
          if (struct && open.has(t.name)) {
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
                  <td />
                  <td>{usage(t)}</td>
                  <td className="lx-mon-desc">{memberHelp(t.type, m)}</td>
                </tr>,
              )
            }
          }
          return rows
        })}
        {modules.flatMap((m) => {
          const rows = [
            <tr key={m.base} className="lx-module-row">
              <td className="lx-mon-name">
                {expander(m.base)}
                {m.base}
              </td>
              <td className="lx-mon-value">{'{...}'}</td>
              <td />
              <td>{`SIM_${m.kind}:${m.base.endsWith('I') ? 'I' : 'O'}:0`}</td>
              <td />
              <td>{m.base.endsWith('I') ? 'Input' : 'Output'}</td>
              <td className="lx-mon-desc">
                Slot {m.slot}: {m.name}
              </td>
            </tr>,
          ]
          if (open.has(m.base)) {
            rows.push(
              <tr key={`${m.base}.Fault`} className="lx-member">
                <td className="lx-mon-name">
                  <span className="lx-expand-pad" />
                  <span className="lx-indent">{m.base}.Fault</span>
                </td>
                <td className="lx-mon-value">0</td>
                <td>Decimal</td>
                <td>DINT</td>
                <td />
                <td />
                <td className="lx-mon-desc">Module fault bits (0 = OK)</td>
              </tr>,
            )
            for (const p of m.points) {
              rows.push(
                <tr key={p.address} className={`lx-member${p.tag.type === 'BOOL' && bit(values, p.tag.name) ? ' on' : ''}`}>
                  <td className="lx-mon-name">
                    <span className="lx-expand-pad" />
                    <span className="lx-indent">{p.address}</span>
                  </td>
                  <td className="lx-mon-value">{monitorValue(p.tag, values)}</td>
                  <td>{p.tag.type === 'REAL' ? 'Float' : 'Decimal'}</td>
                  <td>{p.tag.type}</td>
                  <td />
                  <td />
                  <td className="lx-mon-desc">Used by alias {p.tag.name}</td>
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
