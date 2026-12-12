import { FRIENDLY_NAMES, type Op } from '../engine'
import { SYMBOLS } from '../editor/symbols'

const GLOSSARY: { op: Op; what: string }[] = [
  { op: 'XIC', what: 'Examine If Closed. Passes power when its bit is ON (1). Think “if this is on…”.' },
  { op: 'XIO', what: 'Examine If Open. Passes power when its bit is OFF (0). Think “if this is NOT on…”.' },
  { op: 'OTE', what: 'Output Energize. Sets its bit ON while the rung has power, and OFF when it doesn’t.' },
  { op: 'OTL', what: 'Output Latch. Sets its bit ON when the rung has power, and leaves it ON afterwards.' },
  { op: 'OTU', what: 'Output Unlatch. Sets its bit OFF when the rung has power. Pairs with OTL.' },
  { op: 'TON', what: 'Timer On Delay. While the rung has power, .ACC counts up; .DN turns on when it reaches .PRE. Resets when the rung loses power.' },
  { op: 'TOF', what: 'Timer Off Delay. .DN is on while the rung has power, and stays on for .PRE after the rung loses power.' },
  { op: 'CTU', what: 'Count Up. Adds 1 to .ACC each time the rung goes from off to on. .DN turns on when .ACC reaches .PRE.' },
  { op: 'RES', what: 'Reset. Puts a timer’s or counter’s .ACC back to 0 and clears its done bit.' },
]

/** Getting-started guide: the ideas behind the levels, in plain words. */
export function Learn() {
  return (
    <article className="learn">
      <a className="back" href="#/">
        ← Home
      </a>
      <h2>Getting started</h2>

      <h3>What is a PLC?</h3>
      <p>
        A PLC (programmable logic controller) is a rugged computer that runs machines: conveyors, pumps, packaging
        lines, car washes. Wires from buttons, switches and sensors come into its <b>inputs</b>. Wires to lights,
        motors and valves go out from its <b>outputs</b>. The program decides which outputs to turn on, based on the
        inputs.
      </p>

      <h3>Ladder logic</h3>
      <p>
        Ladder logic is the most common way to program a PLC. It looks like an electrical drawing: two vertical
        <b> rails</b> with horizontal <b>rungs</b> between them, like a ladder. Imagine power flowing from the left
        rail to the right. Instructions on the left of a rung are like switches that let power through or block it.
        An output on the right does something when power reaches it.
      </p>
      <ul>
        <li>
          Instructions <b>in a row</b> work like AND: power must pass every one.
        </li>
        <li>
          A <b>branch</b> gives power a second path, which works like OR: power can take either path.
        </li>
      </ul>

      <h3>The scan cycle</h3>
      <p>A PLC runs its program over and over, many times a second. Each pass is called a scan:</p>
      <ol>
        <li>
          <b>Read inputs.</b> Take a snapshot of every button, switch and sensor.
        </li>
        <li>
          <b>Solve the logic.</b> Run the rungs from top to bottom, each one left to right. A rung can use a bit that a
          rung above it just changed.
        </li>
        <li>
          <b>Write outputs.</b> Send the results to the lights, motors and valves.
        </li>
      </ol>
      <p>
        In Ladder Quest each scan stands for 0.1 seconds. Use <b>Step one scan</b> to watch it happen one pass at a
        time.
      </p>

      <h3>Tags, bits and normally closed buttons</h3>
      <p>
        Every input, output and internal value has a name called a <b>tag</b>. A BOOL tag is a single bit: ON (1) or
        OFF (0). Timers and counters are tags with several parts: <code>.PRE</code> (the preset),{' '}
        <code>.ACC</code> (the accumulated value) and status bits such as <code>.DN</code> (done).
      </p>
      <p>
        Stop buttons are usually wired <b>normally closed</b>: the input is ON until someone presses the button. If a
        wire breaks, the input goes OFF and the machine stops, which is the safe way to fail. That’s why a stop button
        is usually examined with XIC (“Is it on?”), not XIO.
      </p>

      <h3>Instructions</h3>
      <table className="glossary">
        <thead>
          <tr>
            <th>Symbol</th>
            <th>In this game</th>
            <th>Mnemonic</th>
            <th>What it does</th>
          </tr>
        </thead>
        <tbody>
          {GLOSSARY.map(({ op, what }) => (
            <tr key={op}>
              <td className="symbol">{SYMBOLS[op]}</td>
              <td>{FRIENDLY_NAMES[op]}</td>
              <td>
                <code>{op}</code>
              </td>
              <td>{what}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <p className="learn-cta">
        <a className="button primary" href="#/level/1">
          Try level 1
        </a>
      </p>
    </article>
  )
}
