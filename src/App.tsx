import { useEffect, useState } from 'react'
import { Bench } from './editor/Bench'
import { Learn } from './game/Learn'
import { LevelPage } from './game/LevelPage'
import { loadProgress } from './game/progress'
import { HmiLevelPage } from './game/HmiLevelPage'
import { StLevelPage } from './game/StLevelPage'
import { NetLevelPage } from './game/NetLevelPage'
import { LEVELS, TRACKS, isPlayable, levelTitle } from './game/levels'
import './App.css'
import './editor/editor.css'
import './game/game.css'

/** Tiny hash router: #/, #/bench, #/level/3. Hash links work on GitHub Pages. */
function useRoute(): string {
  const [hash, setHash] = useState(window.location.hash)
  useEffect(() => {
    const onChange = () => {
      setHash(window.location.hash)
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return hash.replace(/^#\/?/, '')
}

function App() {
  const route = useRoute()
  const levelMatch = /^level\/(\d+)$/.exec(route)
  const levelIndex = levelMatch ? LEVELS.findIndex((l) => l.number === Number(levelMatch[1])) : -1
  const level = levelIndex >= 0 ? LEVELS[levelIndex] : undefined

  let page
  if (level?.play) {
    page = <LevelPage key={level.number} level={level} next={LEVELS[levelIndex + 1]} />
  } else if (level?.hmi) {
    page = <HmiLevelPage key={level.number} level={level} next={LEVELS[levelIndex + 1]} />
  } else if (level?.st) {
    page = <StLevelPage key={level.number} level={level} next={LEVELS[levelIndex + 1]} />
  } else if (level?.net) {
    page = <NetLevelPage key={level.number} level={level} next={LEVELS[levelIndex + 1]} />
  } else if (route === 'learn') {
    page = <Learn />
  } else if (route === 'bench') {
    page = (
      <section>
        <a className="back" href="#/">
          ← Home
        </a>
        <h2>Practice bench</h2>
        <p className="intro">
          No goal here, just a panel to experiment with. It starts with a classic motor start/stop circuit. Press{' '}
          <b>Run</b>, then hold <b>Start</b>: the motor turns on and stays on after you let go, because the <b>Motor</b>{' '}
          contact on the lower branch keeps the rung powered. Hold <b>Stop</b> to break the rung.
        </p>
        <Bench />
      </section>
    )
  } else {
    page = <Home />
  }

  return (
    <main className="app">
      <header>
        <a href="#/" className="title-link">
          <h1>Ladder Quest</h1>
        </a>
        <p className="tagline">Learn PLC ladder logic by programming machines, one rung at a time.</p>
      </header>
      {page}
    </main>
  )
}

function Home() {
  const { completed } = loadProgress()
  const nextLevel = LEVELS.find((l) => isPlayable(l) && !completed.includes(l.number))
  return (
    <>
      <section className="hero">
        <p>
          You’re the new controls technician at a small plant. Each level is a machine that needs a program. Build the
          ladder logic, press Run, and watch the machine respond. No experience needed.
        </p>
        <div className="hero-actions">
          {nextLevel ? (
            <a className="button primary" href={`#/level/${nextLevel.number}`}>
              {completed.length === 0 ? 'Start level 1' : `Continue: ${levelTitle(nextLevel)}`}
            </a>
          ) : (
            <span className="all-done">You’ve finished every level. Nice work!</span>
          )}
          <a className="button" href="#/learn">
            Getting started guide
          </a>
          <a className="button" href="#/bench">
            Practice bench
          </a>
        </div>
      </section>

      {TRACKS.map((track) => {
        const levels = LEVELS.filter((l) => l.track === track.id)
        const playable = levels.filter(isPlayable)
        const done = playable.filter((l) => completed.includes(l.number)).length
        const prereq = track.needs ? LEVELS.filter((l) => l.track === track.needs && isPlayable(l)) : []
        const locked = prereq.some((l) => !completed.includes(l.number))
        const needsName = TRACKS.find((t) => t.id === track.needs)?.name
        return (
          <section key={track.id} className={`track${locked ? ' locked' : ''}`}>
            <h2>
              {track.name}
              {playable.length > 0 && (
                <span className="track-progress">
                  {done} / {playable.length}
                </span>
              )}
            </h2>
            <p className="progress-note">
              {track.blurb}
              {locked && needsName && ` Recommended after the ${needsName} track, but you can jump in any time.`}
            </p>
            {levels.length === 0 ? (
              <p className="level-status">Coming soon.</p>
            ) : (
              <ol className="levels">
                {levels.map((level) => (
                  <li key={level.number} className="level">
                    <div className="level-head">
                      <span className={`level-number${completed.includes(level.number) ? ' done' : ''}`}>
                        {completed.includes(level.number) ? '✓' : levelTitle(level).split(' ').at(-1)}
                      </span>
                      <span className="level-machine">{level.machine}</span>
                      {isPlayable(level) ? (
                        <a className="level-play" href={`#/level/${level.number}`}>
                          {completed.includes(level.number) ? 'Play again →' : 'Play →'}
                        </a>
                      ) : (
                        <span className="level-status">Coming soon</span>
                      )}
                    </div>
                    <p className="level-goal">{level.goal}</p>
                    <p className="level-teaches">You'll learn: {level.teaches.join(', ')}</p>
                  </li>
                ))}
              </ol>
            )}
          </section>
        )
      })}
      <p className="progress-note">Your progress and programs are saved in this browser.</p>
    </>
  )
}

export default App
