import { useState } from 'react'
import { checkNet } from '../net/check'
import '../net/net.css'
import { NetWorkbench } from '../net/NetWorkbench'
import { loadNet, saveNet } from '../net/storage'
import type { NetProject } from '../net/types'
import { CheckReport } from './CheckReport'
import type { CheckResult } from './checker'
import { levelTitle, type LevelInfo } from './levels'
import { markComplete } from './progress'

interface Props {
  level: LevelInfo
  next?: LevelInfo
}

export function NetLevelPage({ level, next }: Props) {
  const play = level.net!
  const [project, setProject] = useState<NetProject>(() => loadNet(level.number) ?? play.start)
  const [hintsShown, setHintsShown] = useState(1)
  const [result, setResult] = useState<CheckResult | null>(null)

  const change = (p: NetProject) => {
    setProject(p)
    setResult(null)
    saveNet(level.number, p === play.start ? null : p)
  }

  const check = () => {
    const r = checkNet(project, play.checks)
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

      <NetWorkbench
        play={play}
        project={project}
        onProjectChange={change}
        actions={
          <>
            <button onClick={() => change(play.start)} title="Throw away your changes and start over">
              Start over
            </button>
            <button className="check" onClick={check}>
              ✓ Check my setup
            </button>
          </>
        }
      />

      {result && <CheckReport result={result} next={next} />}
    </div>
  )
}
