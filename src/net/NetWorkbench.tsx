import { useMemo, useState, type ReactNode } from 'react'
import { analyze, ioAddresses, resolveAddress } from './analyze'
import { KIND_NAMES, MODULE_NAMES, type IoEntry, type Led, type ModuleType, type NetDevice, type NetPlay, type NetProject } from './types'

interface Props {
  play: NetPlay
  project: NetProject
  onProjectChange: (project: NetProject) => void
  actions?: ReactNode
}

const newId = () => `n${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

const LED_TEXT: Record<Led, string> = {
  off: 'Off: no power, no cable, or no IP address',
  green: 'Solid green: connected and talking',
  'flash-green': 'Flashing green: has an address, but no connection',
  'flash-red': 'Flashing red: a connection failed or timed out',
  red: 'Solid red: duplicate IP address',
}

export function LedDot({ led, label }: { led: Led; label: string }) {
  return <span className={`net-led ${led}`} role="img" aria-label={`${label}: ${LED_TEXT[led]}`} title={LED_TEXT[led]} />
}

/** Network diagram, device settings and controller I/O configuration. */
export function NetWorkbench({ play, project, onProjectChange, actions }: Props) {
  const analysis = useMemo(() => analyze(project), [project])
  const [selectedId, setSelectedId] = useState<string>(project.devices.find((d) => !d.locked)?.id ?? project.devices[0].id)
  const [entryId, setEntryId] = useState<string | null>(project.io.find((e) => !e.locked)?.id ?? null)
  /** Field inputs the player has switched on, by "deviceId:slot:point". */
  const [field, setField] = useState<Record<string, boolean>>({})

  const selected = project.devices.find((d) => d.id === selectedId) ?? project.devices[0]
  const status = analysis.devices[selected.id]
  const entry = project.io.find((e) => e.id === entryId)

  const changeDevice = (patch: Partial<NetDevice>) =>
    onProjectChange({ ...project, devices: project.devices.map((d) => (d.id === selected.id ? { ...d, ...patch } : d)) })
  const changeEntry = (patch: Partial<IoEntry>) =>
    entry && onProjectChange({ ...project, io: project.io.map((e) => (e.id === entry.id ? { ...e, ...patch } : e)) })
  const addEntry = (kind: IoEntry['kind']) => {
    const e: IoEntry = { id: newId(), kind, name: '', ip: '', modules: kind === 'adapter' ? ['in8'] : [], rpi: kind === 'drive' ? 20 : 50 }
    onProjectChange({ ...project, io: [...project.io, e] })
    setEntryId(e.id)
  }
  const removeEntry = () => {
    if (!entry) return
    onProjectChange({ ...project, io: project.io.filter((e) => e.id !== entry.id) })
    setEntryId(null)
  }

  const me = project.devices.find((d) => d.mine)
  const addresses = ioAddresses(project)

  return (
    <div className="bench net-bench">
      <div className="toolbar">{actions}</div>

      <div className="net-diagram" aria-label="Network">
        <div className="net-switch">
          <span>Network switch</span>
          <span className="net-ports">
            {project.devices.map((d) => (
              <span key={d.id} className={`net-port${d.plugged ? ' lit' : ''}`} title={`${d.name}: ${d.plugged ? 'link' : 'no link'}`} />
            ))}
          </span>
        </div>
        <div className="net-devices">
          {project.devices.map((d) => {
            const s = analysis.devices[d.id]
            return (
              <button key={d.id} className={`net-device${d.id === selected.id ? ' selected' : ''}${d.plugged ? '' : ' unplugged'}`} onClick={() => setSelectedId(d.id)}>
                <span className={`net-cable${d.plugged ? '' : ' cut'}`} />
                <span className={`net-icon ${d.kind}`} aria-hidden />
                <span className="net-name">{d.name}</span>
                <span className="net-kind">{KIND_NAMES[d.kind]}</span>
                <span className="net-ip">{d.ip || 'no address'}</span>
                <span className="net-leds">
                  <span>
                    <span className={`net-led ${d.plugged ? 'green' : 'off'}`} title={d.plugged ? 'Link: cable connected' : 'Link: no cable'} /> LINK
                  </span>
                  <span>
                    <LedDot led={s.ns} label={`${d.name} network status`} /> NS
                  </span>
                </span>
              </button>
            )
          })}
        </div>
      </div>

      <div className="net-columns">
        <div className="net-panel">
          <h3>
            {selected.name} <span className="net-kind">{KIND_NAMES[selected.kind]}</span>
          </h3>
          <div className={`net-status ${status.ok ? 'ok' : 'bad'}`}>
            <LedDot led={status.ns} label="Network status" /> {status.notes[0]}
          </div>
          <label className="net-field">
            IP address
            <input value={selected.ip} disabled={selected.locked} placeholder="e.g. 192.168.1.20" onChange={(e) => changeDevice({ ip: e.target.value })} />
          </label>
          <label className="net-field">
            Subnet mask
            <input value={selected.mask} disabled={selected.locked} onChange={(e) => changeDevice({ mask: e.target.value })} />
          </label>
          {selected.locked && <p className="net-note">This device’s address is already set and correct. Leave it as it is.</p>}
          {play.cables && (
            <label className="net-check">
              <input type="checkbox" checked={selected.plugged} onChange={(e) => changeDevice({ plugged: e.target.checked })} /> Cable plugged into the switch
            </label>
          )}
          {selected.kind === 'adapter' && selected.modules && (
            <div className="net-rack">
              <h4>What’s really in this rack</h4>
              <ol className="net-slots">
                <li>
                  <b>Slot 0:</b> the network adapter itself
                </li>
                {selected.modules.map((m, i) => (
                  <li key={i}>
                    <b>Slot {i + 1}:</b> {MODULE_NAMES[m]}
                    {selected.wiring?.[i + 1] && (
                      <ul className="net-wiring">
                        {selected.wiring[i + 1].map((w, pt) =>
                          w ? (
                            <li key={pt}>
                              Point {pt}: {w}
                              {m === 'in8' && (
                                <button
                                  className={`net-toggle${field[`${selected.id}:${i + 1}:${pt}`] ? ' on' : ''}`}
                                  onClick={() => setField((f) => ({ ...f, [`${selected.id}:${i + 1}:${pt}`]: !f[`${selected.id}:${i + 1}:${pt}`] }))}
                                >
                                  {field[`${selected.id}:${i + 1}:${pt}`] ? 'ON' : 'OFF'}
                                </button>
                              )}
                            </li>
                          ) : null,
                        )}
                      </ul>
                    )}
                  </li>
                ))}
              </ol>
            </div>
          )}
          {selected.kind === 'drive' && <p className="net-note">A drive (VFD) controls a motor’s speed. Over the network it takes start, stop and speed commands and reports its status and faults.</p>}
          <details className="net-legend">
            <summary>What do the lights mean?</summary>
            <ul>
              {(Object.keys(LED_TEXT) as Led[]).map((l) => (
                <li key={l}>
                  <LedDot led={l} label="Example" /> {LED_TEXT[l]}
                </li>
              ))}
            </ul>
          </details>
        </div>

        {play.panels.includes('io') && (
          <div className="net-panel">
            <h3>I/O configuration {me && <span className="net-kind">in {me.name}</span>}</h3>
            <p className="net-note">The devices this controller connects to. Each one must match the real hardware: same address, same kind, same cards.</p>
            <ul className="net-tree">
              {project.io.length === 0 && <li className="net-note">Nothing yet.</li>}
              {project.io.map((e) => {
                const s = analysis.io[e.id]
                return (
                  <li key={e.id}>
                    <button className={`net-entry${e.id === entryId ? ' selected' : ''}`} onClick={() => setEntryId(e.id)}>
                      <span className={s.ok ? 'net-ok' : 'net-warn'}>{s.ok ? '✓' : '⚠'}</span> {e.name || '(no name)'}{' '}
                      <span className="net-kind">
                        {KIND_NAMES[e.kind]} at {e.ip || '?'}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
            {!play.ioReadOnly && (
            <div className="net-add">
              <button onClick={() => addEntry('adapter')}>+ Remote I/O drop</button>
              <button onClick={() => addEntry('drive')}>+ Drive</button>
            </div>
            )}
            {entry && (
              <div className="net-entry-edit">
                <div className={`net-status ${analysis.io[entry.id].ok ? 'ok' : 'bad'}`}>
                  {analysis.io[entry.id].ok ? '✓ Connection running.' : `⚠ ${analysis.io[entry.id].problem}`}
                </div>
                {entry.locked && <p className="net-note">Someone else set this one up. It’s read-only.</p>}
                <label className="net-field">
                  Name
                  <input value={entry.name} disabled={entry.locked} placeholder="e.g. Conveyor_IO" onChange={(e) => changeEntry({ name: e.target.value })} />
                </label>
                <label className="net-field">
                  IP address
                  <input value={entry.ip} disabled={entry.locked} onChange={(e) => changeEntry({ ip: e.target.value })} />
                </label>
                <label className="net-field">
                  RPI (ms)
                  <input
                    type="number"
                    min={2}
                    max={750}
                    value={entry.rpi}
                    disabled={entry.locked}
                    onChange={(e) => changeEntry({ rpi: Number(e.target.value) })}
                  />
                </label>
                {entry.kind === 'adapter' && (
                  <div>
                    <h4>Cards (slot 0 is the adapter)</h4>
                    {entry.modules.map((m, i) => (
                      <label key={i} className="net-field">
                        Slot {i + 1}
                        <select
                          value={m}
                          disabled={entry.locked}
                          onChange={(e) => changeEntry({ modules: entry.modules.map((x, j) => (j === i ? (e.target.value as ModuleType) : x)) })}
                        >
                          {(Object.keys(MODULE_NAMES) as ModuleType[]).map((t) => (
                            <option key={t} value={t}>
                              {MODULE_NAMES[t]}
                            </option>
                          ))}
                        </select>
                      </label>
                    ))}
                    {!entry.locked && (
                      <div className="net-add">
                        <button onClick={() => changeEntry({ modules: [...entry.modules, 'in8'] })}>+ Slot</button>
                        {entry.modules.length > 0 && <button onClick={() => changeEntry({ modules: entry.modules.slice(0, -1) })}>− Last slot</button>}
                      </div>
                    )}
                  </div>
                )}
                {entry.kind === 'drive' && entry.name && (
                  <p className="net-note">
                    Creates tags such as <code>{entry.name}:O.Start</code>, <code>{entry.name}:O.FreqCommand</code> and <code>{entry.name}:I.Active</code>.
                  </p>
                )}
                {!entry.locked && (
                  <button className="link" onClick={removeEntry}>
                    Delete this entry
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {play.panels.includes('aliases') && (
        <div className="net-panel">
          <h3>Alias tags</h3>
          <p className="net-note">
            An alias is a friendly name for a raw I/O address, so the program says <code>Box_Eye</code> instead of <code>Conveyor_IO:1:I.Data.3</code>. Addresses
            appear here once the cards are in the I/O configuration.
          </p>
          <table className="net-aliases">
            <thead>
              <tr>
                <th>Alias</th>
                <th>Points to</th>
                <th>Live value</th>
              </tr>
            </thead>
            <tbody>
              {project.aliases.map((al) => {
                const r = al.address ? resolveAddress(project, analysis, al.address) : null
                const value = r && r.dir === 'I' && r.live ? (field[`${r.device.id}:${r.slot}:${r.point}`] ? 'ON (1)' : 'OFF (0)') : '—'
                return (
                  <tr key={al.name}>
                    <td>
                      <code>{al.name}</code>
                      <div className="net-note">{al.description}</div>
                    </td>
                    <td>
                      <select
                        value={al.address}
                        aria-label={`${al.name} address`}
                        onChange={(e) => onProjectChange({ ...project, aliases: project.aliases.map((x) => (x.name === al.name ? { ...x, address: e.target.value } : x)) })}
                      >
                        <option value="">(pick an address)</option>
                        {(addresses.includes(al.address) || !al.address ? addresses : [al.address, ...addresses]).map((ad) => (
                          <option key={ad} value={ad}>
                            {ad}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>{value}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          <p className="net-note">Flip the inputs on the rack’s wiring list to watch the alias values change.</p>
        </div>
      )}
    </div>
  )
}
