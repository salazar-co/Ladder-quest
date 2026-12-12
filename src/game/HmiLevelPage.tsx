import { useState } from 'react'
import { checkHmi } from '../hmi/check'
import { HmiWorkbench } from '../hmi/HmiWorkbench'
import { loadScreens, saveScreens } from '../hmi/storage'
import type { HmiProject } from '../hmi/types'
import '../hmi/hmi.css'
import { CheckReport } from './CheckReport'
import type { CheckResult } from './checker'
import { levelTitle, type LevelInfo } from './levels'
import { markComplete } from './progress'

interface Props {
  level: LevelInfo
  next?: LevelInfo
}

export function HmiLevelPage({ level, next }: Props) {
  const play = level.hmi!
  const [project, setProject] = useState<HmiProject>(() => loadScreens(level.number) ?? play.start)
  const [hintsShown, setHintsShown] = useState(1)
  const [result, setResult] = useState<CheckResult | null>(null)

  const change = (p: HmiProject) => {
    setProject(p)
    setResult(null)
    saveScreens(level.number, p === play.start ? null : p)
  }

  const check = () => {
    const r = checkHmi(project, play)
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

      <HmiWorkbench
        play={play}
        project={project}
        onProjectChange={change}
        actions={
          <>
            <button onClick={() => change(play.start)} title="Throw away your screen and start over">
              Start over
            </button>
            <button className="check" onClick={check}>
              ✓ Check my screen
            </button>
          </>
        }
      />

      {result && <CheckReport result={result} next={next} />}
    </div>
  )
}
