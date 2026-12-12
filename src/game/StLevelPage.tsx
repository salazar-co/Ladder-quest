import { useState } from 'react'
import { SCAN_TIME_MS } from '../engine'
import { compile, runSt, tryCompile } from '../st/st'
import '../st/st.css'
import { loadCode, saveCode } from '../st/storage'
import { StWorkbench } from '../st/StWorkbench'
import { CheckReport } from './CheckReport'
import { checkRunner, type CheckResult } from './checker'
import { levelTitle, type LevelInfo } from './levels'
import { markComplete } from './progress'

interface Props {
  level: LevelInfo
  next?: LevelInfo
}

export function StLevelPage({ level, next }: Props) {
  const play = level.st!
  const [code, setCode] = useState(() => loadCode(level.number) ?? play.start)
  const [hintsShown, setHintsShown] = useState(1)
  const [result, setResult] = useState<CheckResult | null>(null)

  const change = (c: string) => {
    setCode(c)
    setResult(null)
    saveCode(level.number, c === play.start ? null : c)
  }

  const check = () => {
    const { error } = tryCompile(code, play.tags)
    let r: CheckResult
    if (error) r = { passed: false, problems: [error], results: [] }
    else {
      const program = compile(code, play.tags)
      r = checkRunner((v, i) => runSt(program, play.tags, v, i, SCAN_TIME_MS), play.tags, play.tests, { plant: play.plant, initial: play.initial })
    }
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

      <StWorkbench
        tags={play.tags}
        devices={play.devices}
        code={code}
        onCodeChange={change}
        plant={play.plant}
        initial={play.initial}
        actions={
          <>
            <button onClick={() => change(play.start)} title="Throw away your code and start over">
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
