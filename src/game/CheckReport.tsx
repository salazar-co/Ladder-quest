import type { CheckResult } from './checker'
import { isPlayable, levelTitle, type LevelInfo } from './levels'

export function CheckReport({ result, next }: { result: CheckResult; next?: LevelInfo }) {
  if (result.problems.length > 0) {
    return (
      <div className="report fail" role="status">
        <h3>Not quite ready to test</h3>
        <p>Fix these first:</p>
        <ul>
          {result.problems.map((p, i) => (
            <li key={i}>{p}</li>
          ))}
        </ul>
      </div>
    )
  }
  return (
    <div className={`report ${result.passed ? 'pass' : 'fail'}`} role="status">
      <h3>{result.passed ? '🎉 Level complete!' : 'Almost there'}</h3>
      <ul className="results">
        {result.results.map((r) => (
          <li key={r.name} className={r.passed ? 'ok' : 'bad'}>
            <span className="mark">{r.passed ? '✓' : '✗'}</span> {r.name}
            {r.message && <div className="why">{r.message}</div>}
          </li>
        ))}
      </ul>
      {result.passed &&
        (next && isPlayable(next) ? (
          <a className="next" href={`#/level/${next.number}`}>
            Next: {levelTitle(next)}, {next.machine} →
          </a>
        ) : (
          <p>That’s every level available so far. More are on the way!</p>
        ))}
    </div>
  )
}
