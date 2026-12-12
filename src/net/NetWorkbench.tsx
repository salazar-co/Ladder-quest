import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { analyze, findTag, ioAddresses, resolveAddress } from './analyze'
import { KIND_NAMES, MODULE_NAMES, TRIGGERS, type Consumed, type CtrlTag, type IoEntry, type Led, type ModuleType, type MsgConfig, type MsgTrigger, type NetDevice, type NetPlay, type NetProject } from './types'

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

/** A made-up live value for another controller's tag, so data visibly moves. */
function liveValue(tag: CtrlTag, t: number): string {
  if (tag.type === 'BOOL') return Math.floor(t / 3) % 2 ? 'ON (1)' : 'OFF (0)'
  if (tag.type === 'DINT') return String(140 + Math.floor(t / 2))
  return (120 + 10 * Math.sin(t / 3)).toFixed(1)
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
  const live = play.panels.includes('msg') || play.panels.includes('produce')
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    if (!live) return
    const id = setInterval(() => setSeconds((x) => x + 1), 1000)
    return () => clearInterval(id)
  }, [live])

  const msg = project.msg
  const changeMsg = (patch: Partial<MsgConfig>) => msg && onProjectChange({ ...project, msg: { ...msg, ...patch } })
  const consumed = project.consumed ?? []
  const changeConsumed = (id: string, patch: Partial<Consumed>) =>
    onProjectChange({ ...project, consumed: consumed.map((c) => (c.id === id ? { ...c, ...patch } : c)) })
  const toggleProduced = (tag: string, on: boolean) => changeDevice({ tags: selected.tags?.map((t) => (t.name === tag ? { ...t, produced: on } : t)) })
  const msgTarget = msg ? project.devices.find((d) => d.ip.trim() === msg.targetIp.trim() && d.kind === 'controller' && !d.mine) : undefined
  const msgRemote = msg && msgTarget ? findTag(msgTarget, msg.remoteTag) : undefined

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
          {selected.kind === 'controller' && selected.tags && (
            <div>
              <h4>{selected.mine ? 'Tags in this controller (yours)' : 'Tags in this controller'}</h4>
              <table className="net-aliases">
                <tbody>
                  {selected.tags.map((t) => (
                    <tr key={t.name}>
                      <td>
                        <code>{t.name}</code>
                        {t.description && <div className="net-note">{t.description}</div>}
                      </td>
                      <td>{t.type}</td>
                      {!selected.mine && <td>{liveValue(t, seconds)}</td>}
                      {play.panels.includes('produce') && !selected.mine && (
                        <td>
                          <label className="net-check">
                            <input type="checkbox" checked={Boolean(t.produced)} onChange={(e) => toggleProduced(t.name, e.target.checked)} /> Produced
                          </label>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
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
              {play.panels.includes('produce') && <button onClick={() => addEntry('controller')}>+ Controller</button>}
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

      {play.panels.includes('msg') && msg && (
        <div className="net-panel">
          <h3>Message (MSG) setup {me && <span className="net-kind">in {me.name}</span>}</h3>
          <p className="net-note">A message asks another controller for data (Read) or sends it data (Write), when the rung tells it to.</p>
          <div className={`net-status ${analysis.msg?.ok ? 'ok' : 'bad'}`}>{analysis.msg?.ok ? '✓ The message gets through (.DN bit on).' : `⚠ Error (.ER bit on): ${analysis.msg?.problem}`}</div>
          <label className="net-field">
            Message type
            <select value={msg.type} onChange={(e) => changeMsg({ type: e.target.value as MsgConfig['type'] })}>
              <option value="">(pick one)</option>
              <option value="read">Read (data table read)</option>
              <option value="write">Write (data table write)</option>
            </select>
          </label>
          <label className="net-field">
            {msg.type === 'write' ? 'Source tag (here)' : 'Remote tag (there)'}
            <input value={msg.type === 'write' ? msg.localTag : msg.remoteTag} onChange={(e) => changeMsg(msg.type === 'write' ? { localTag: e.target.value } : { remoteTag: e.target.value })} />
          </label>
          <label className="net-field">
            {msg.type === 'write' ? 'Destination tag (there)' : 'Destination tag (here)'}
            <input value={msg.type === 'write' ? msg.remoteTag : msg.localTag} onChange={(e) => changeMsg(msg.type === 'write' ? { remoteTag: e.target.value } : { localTag: e.target.value })} />
          </label>
          <h4>Path</h4>
          <label className="net-field">
            Their IP address
            <input value={msg.targetIp} placeholder="e.g. 192.168.1.50" onChange={(e) => changeMsg({ targetIp: e.target.value })} />
          </label>
          <label className="net-field">
            Their slot
            <input value={msg.slot} placeholder="e.g. 0" onChange={(e) => changeMsg({ slot: e.target.value })} />
          </label>
          <p className="net-note">
            Path as you’d type it: <code>2, {msg.targetIp || '?'}, 1, {msg.slot || '?'}</code> (out the Ethernet port 2, to that address, onto its backplane 1, to that slot).
          </p>
          <h4>What fires it</h4>
          {(Object.keys(TRIGGERS) as MsgTrigger[]).map((t) => (
            <label key={t} className="net-check">
              <input type="radio" name="trigger" checked={msg.trigger === t} onChange={() => changeMsg({ trigger: t })} /> <b>{TRIGGERS[t].label}</b>
              <div className="net-note">{TRIGGERS[t].help}</div>
            </label>
          ))}
          {msgTarget && msgRemote && (
            <p className="net-note">
              Live: {msgTarget.name}’s {msgRemote.name} is <b>{liveValue(msgRemote, seconds)}</b>. Your {msg.localTag || 'tag'} is{' '}
              <b>
                {analysis.msg?.ok && msg.type === 'read'
                  ? liveValue(msgRemote, msg.trigger === 'once' ? 0 : seconds)
                  : '0 (not updated)'}
              </b>
              .
            </p>
          )}
        </div>
      )}

      {play.panels.includes('produce') && (
        <div className="net-panel">
          <h3>Consumed tags {me && <span className="net-kind">in {me.name}</span>}</h3>
          <p className="net-note">
            A consumed tag receives another controller’s produced tag automatically, every RPI. No message, no rung. The producer must be in your I/O configuration
            and the tag must be marked Produced over there.
          </p>
          {consumed.map((c) => {
            const st = analysis.consumed[c.id]
            const producer = project.io.find((e) => e.kind === 'controller' && e.name === c.producer)
            const dev = producer && project.devices.find((d) => d.ip.trim() === producer.ip.trim())
            const remote = findTag(dev, c.remoteTag)
            return (
              <div key={c.id} className="net-entry-edit">
                <div className={`net-status ${st.ok ? 'ok' : 'bad'}`}>
                  {st.ok ? `✓ Receiving every ${c.rpi} ms. Live value: ${remote ? liveValue(remote, seconds) : '?'}` : `⚠ ${st.problem}`}
                </div>
                <label className="net-field">
                  Name
                  <input value={c.name} onChange={(e) => changeConsumed(c.id, { name: e.target.value })} />
                </label>
                <label className="net-field">
                  Data type
                  <select value={c.type} onChange={(e) => changeConsumed(c.id, { type: e.target.value as CtrlTag['type'] })}>
                    <option>BOOL</option>
                    <option>DINT</option>
                    <option>REAL</option>
                  </select>
                </label>
                <label className="net-field">
                  Producer
                  <select value={c.producer} onChange={(e) => changeConsumed(c.id, { producer: e.target.value })}>
                    <option value="">(pick a controller)</option>
                    {project.io
                      .filter((e) => e.kind === 'controller')
                      .map((e) => (
                        <option key={e.id} value={e.name}>
                          {e.name || '(no name)'}
                        </option>
                      ))}
                  </select>
                </label>
                <label className="net-field">
                  Remote tag
                  <input value={c.remoteTag} onChange={(e) => changeConsumed(c.id, { remoteTag: e.target.value })} />
                </label>
                <label className="net-field">
                  RPI (ms)
                  <input type="number" min={2} max={750} value={c.rpi} onChange={(e) => changeConsumed(c.id, { rpi: Number(e.target.value) })} />
                </label>
                <button className="link" onClick={() => onProjectChange({ ...project, consumed: consumed.filter((x) => x.id !== c.id) })}>
                  Delete this tag
                </button>
              </div>
            )
          })}
          <div className="net-add">
            <button onClick={() => onProjectChange({ ...project, consumed: [...consumed, { id: newId(), name: '', type: 'DINT', producer: '', remoteTag: '', rpi: 50 }] })}>
              + Consumed tag
            </button>
          </div>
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
