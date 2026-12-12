import { useState } from 'react'
import type { Program } from '../engine'
import { Workbench } from '../editor/Workbench'
import { CheckReport } from './CheckReport'
import { checkProgram, type CheckResult } from './checker'
import { levelTitle, type LevelInfo } from './levels'
import { loadProgress, markComplete, saveProgram } from './progress'

interface Props {
  level: LevelInfo
  next?: LevelInfo
}

export function LevelPage({ level, next }: Props) {
  const play = level.play!
  const [program, setProgram] = useState<Program>(() => loadProgress().programs[level.number] ?? play.start)
  const [hintsShown, setHintsShown] = useState(1)
  const [result, setResult] = useState<CheckResult | null>(null)

  const change = (p: Program) => {
    setProgram(p)
    setResult(null)
    saveProgram(level.number, p === play.start ? null : p)
  }

  const check = () => {
    const r = checkProgram(program, play.tags, play.tests, { plant: play.plant, initial: play.initial })
    if (r.passed) markComplete(level.number)
    setResult(r)
  }

  return (
    <div className="level-page">
      <a className="back" href="#/">
        ← All levels
      </a>
      <h2>
        {levelTitle(level)}: {level.machine}
      </h2>

      <div className="brief">
        {play.brief.map((p, i) => (
          <p key={i}>{p}</p>
        ))}
        <p className="level-teaches">You'll learn: {level.teaches.join(', ')}</p>
      </div>

      <div className="hints">
        <h3>Step by step</h3>
        <ol>
          {play.hints.slice(0, hintsShown).map((h, i) => (
            <li key={i}>{h}</li>
          ))}
        </ol>
        {hintsShown < play.hints.length && (
          <button className="link" onClick={() => setHintsShown(hintsShown + 1)}>
            Show the next step
          </button>
        )}
      </div>

      <Workbench
        tags={play.tags}
        devices={play.devices}
        program={program}
        onProgramChange={change}
        plant={play.plant}
        initial={play.initial}
        actions={
          <>
            <button onClick={() => change(play.start)} title="Throw away your rungs and start over">
              Start over
            </button>
            <button className="check" onClick={check}>
              ✓ Check my program
            </button>
          </>
        }
      />

      {result && <CheckReport result={result} next={next} />}
    </div>
  )
}
