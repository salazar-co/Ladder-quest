import { LEVELS } from './game/levels'
import './App.css'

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
