import { Bench } from './editor/Bench'
import { LEVELS } from './game/levels'
import './App.css'
import './editor/editor.css'

function App() {
  return (
    <main className="app">
      <header>
        <h1>Ladder Quest</h1>
        <p className="tagline">
          Learn PLC ladder logic by programming machines, one rung at a time.
        </p>
      </header>

      <section>
        <h2>Practice bench</h2>
        <p className="intro">
          This rung is a classic motor start/stop circuit. Press <b>Run</b>, then hold <b>Start_PB</b>: the motor
          turns on and stays on after you let go, because the <b>Motor</b> contact on the lower branch keeps the rung
          powered. Hold <b>Stop_PB</b> to break the rung. Green wires and boxes show where power is flowing.
        </p>
        <Bench />
      </section>

      <section>
        <h2>Levels</h2>
        <ol className="levels">
          {LEVELS.map((level) => (
            <li key={level.number} className="level">
              <div className="level-head">
                <span className="level-number">{level.number}</span>
                <span className="level-machine">{level.machine}</span>
                <span className="level-status">Coming soon</span>
              </div>
              <p className="level-goal">{level.goal}</p>
              <p className="level-teaches">You'll learn: {level.teaches.join(', ')}</p>
            </li>
          ))}
        </ol>
      </section>
    </main>
  )
}

export default App
