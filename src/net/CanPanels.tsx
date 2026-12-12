import { useState } from 'react'
import { busOrder, canIdBits, canIdText, frameProblems, parseCanId } from './analyze'
import { LedDot, LedLegend } from './Led'
import type { Baud, CanAnalysis, CanBus, CanFrame, CanNode, Question } from './types'

const BAUDS: Baud[] = [125, 250, 500]

/** A CAN trunk with a terminator switch at each end and nodes dropped off it. */
export function CanBusPanel({ bus, analysis, onChange }: { bus: CanBus; analysis: CanAnalysis; onChange: (bus: CanBus) => void }) {
  const [selectedId, setSelectedId] = useState(bus.nodes.find((n) => !n.locked)?.id ?? bus.nodes[0]?.id)
  const node = bus.nodes.find((n) => n.id === selectedId)
  const change = (patch: Partial<CanNode>) => node && onChange({ ...bus, nodes: bus.nodes.map((n) => (n.id === node.id ? { ...n, ...patch } : n)) })
  const status = node && analysis.nodes[node.id]

  const term = (side: 'termStart' | 'termEnd') => (
    <button
      className={`can-term${bus[side] ? ' on' : ''}`}
      aria-pressed={bus[side]}
      title="121 Ω terminating resistor"
      onClick={() => onChange({ ...bus, [side]: !bus[side] })}
    >
      {bus[side] ? '121 Ω' : 'open end'}
    </button>
  )

  return (
    <>
      <div className="net-diagram" aria-label="CAN bus">
        <div className="can-trunk">
          {term('termStart')}
          <div className="can-line">
            {bus.nodes.map((n) => {
              const s = analysis.nodes[n.id]
              return (
                <button key={n.id} className={`net-device can-node${n.id === selectedId ? ' selected' : ''}`} onClick={() => setSelectedId(n.id)}>
                  <span className="net-cable can-drop" />
                  <span className="net-name">{n.name}</span>
                  <span className="net-kind">{n.what}</span>
                  <span className="net-ip">
                    addr {n.address || '?'} · {n.baud}k
                  </span>
                  <span className="net-leds">
                    <span>
                      <LedDot led={s.ns} label={`${n.name} network status`} /> NS
                    </span>
                  </span>
                </button>
              )
            })}
          </div>
          {term('termEnd')}
        </div>
        <p className="net-note">Click an end of the trunk to fit or remove its terminating resistor.</p>
      </div>
      {node && status && (
        <div className="net-panel">
          <h3>
            {node.name} <span className="net-kind">{node.what}</span>
          </h3>
          <div className={`net-status ${status.ok ? 'ok' : 'bad'}`}>
            <LedDot led={status.ns} label="Network status" /> {status.notes[0]}
          </div>
          <label className="net-field">
            Node address
            <input value={node.address} disabled={node.locked} onChange={(e) => change({ address: e.target.value })} />
          </label>
          <label className="net-field">
            Bit rate
            <select value={node.baud} disabled={node.locked} onChange={(e) => change({ baud: Number(e.target.value) as Baud })}>
              {BAUDS.map((b) => (
                <option key={b} value={b}>
                  {b} kbit/s
                </option>
              ))}
            </select>
          </label>
          {node.kind === 'node' && (
            <label className="net-check">
              <input type="checkbox" checked={node.scanned} onChange={(e) => change({ scanned: e.target.checked })} /> In the scanner’s scan list
            </label>
          )}
          {node.locked && <p className="net-note">The scanner is set up already. Match the nodes to it.</p>}
          <LedLegend />
        </div>
      )}
    </>
  )
}

/** Frame IDs, the order they win the bus, and a bit-by-bit arbitration view. */
export function FramesPanel({ frames, onChange }: { frames: CanFrame[]; onChange: (frames: CanFrame[]) => void }) {
  const problems = frameProblems(frames)
  const order = busOrder(frames)
  const [pair, setPair] = useState<[string, string]>([frames[0]?.id, frames[1]?.id])
  const a = frames.find((f) => f.id === pair[0])
  const b = frames.find((f) => f.id === pair[1])
  const ia = a ? parseCanId(a.canId) : null
  const ib = b ? parseCanId(b.canId) : null

  let race = null
  if (a && b && ia !== null && ib !== null && a !== b) {
    const ba = canIdBits(ia)
    const bb = canIdBits(ib)
    const at = [...ba].findIndex((c, i) => c !== bb[i])
    const winner = at < 0 ? null : ba[at] === '0' ? a : b
    race = (
      <div className="can-race">
        {[
          [a, ba],
          [b, bb],
        ].map(([f, bits]) => (
          <div key={(f as CanFrame).id} className="can-bits">
            <span className="can-bits-name">{(f as CanFrame).name}</span>
            {[...(bits as string)].map((c, i) => (
              <span key={i} className={`can-bit${i === at ? ' decide' : ''}${at >= 0 && i > at && f !== winner ? ' lost' : ''}`}>
                {c}
              </span>
            ))}
          </div>
        ))}
        <p className="net-note">
          {winner
            ? `Both send their ID one bit at a time, starting from the left, and listen as they go. A 0 is dominant: it overrides a 1. At bit ${10 - at} (highlighted) ${winner.name} sends 0 while the other sends 1, so ${winner.name} wins and the other backs off and retries later. No data is lost and no time is wasted.`
            : 'Same ID: neither can win, so the frames collide. Every ID must be unique.'}
        </p>
      </div>
    )
  }

  return (
    <div className="net-columns">
      <div className="net-panel">
        <h3>Frames on the bus</h3>
        <p className="net-note">Each frame starts with an 11-bit ID, written in hex. The ID says what the data is and sets its priority: the lower the ID, the higher the priority.</p>
        <table className="net-aliases">
          <thead>
            <tr>
              <th>Frame</th>
              <th>ID (hex)</th>
              <th>Data</th>
            </tr>
          </thead>
          <tbody>
            {frames.map((f) => (
              <tr key={f.id}>
                <td>
                  {f.name}
                  <div className="net-note">from {f.sender}</div>
                </td>
                <td>
                  <input
                    className="can-id"
                    value={f.canId}
                    aria-label={`${f.name} ID`}
                    onChange={(e) => onChange(frames.map((x) => (x.id === f.id ? { ...x, canId: e.target.value } : x)))}
                  />
                  {problems[f.id] && <div className="net-warn can-problem">{problems[f.id]}</div>}
                </td>
                <td>
                  <code>{f.data}</code>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="net-panel">
        <h3>If everyone talks at once</h3>
        <p className="net-note">This is the order the frames get onto the bus when all four nodes start sending at the same moment:</p>
        <ol>
          {order.map((f) => (
            <li key={f.id}>
              {f.name} <code>{canIdText(parseCanId(f.canId)!)}</code>
            </li>
          ))}
        </ol>
        <h4>Watch two frames race</h4>
        <div className="net-add">
          {[0, 1].map((i) => (
            <select key={i} value={pair[i]} aria-label={`Frame ${i + 1}`} onChange={(e) => setPair(i === 0 ? [e.target.value, pair[1]] : [pair[0], e.target.value])}>
              {frames.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          ))}
        </div>
        {race}
      </div>
    </div>
  )
}

export function QuestionsPanel({ questions, answers, onChange }: { questions: Question[]; answers: Record<string, string>; onChange: (a: Record<string, string>) => void }) {
  return (
    <div className="net-panel">
      <h3>Questions</h3>
      {questions.map((q) => (
        <label key={q.id} className="can-question">
          <span>{q.question}</span>
          <input value={answers[q.id] ?? ''} placeholder={q.placeholder} onChange={(e) => onChange({ ...answers, [q.id]: e.target.value })} />
        </label>
      ))}
    </div>
  )
}
