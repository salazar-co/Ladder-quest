import type { HmiProject } from './types'

const KEY = 'ladder-quest:hmi:v1'

function read(): Record<number, HmiProject> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<number, HmiProject>
  } catch {
    return {}
  }
}

/** The player's screen design for a level, if they've saved one. */
export function loadScreens(level: number): HmiProject | undefined {
  const p = read()[level]
  return p && Array.isArray(p.screens) ? p : undefined
}

export function saveScreens(level: number, project: HmiProject | null): void {
  try {
    const all = read()
    if (project) all[level] = project
    else delete all[level]
    localStorage.setItem(KEY, JSON.stringify(all))
  } catch {
    // Storage blocked: the design just won't persist.
  }
}
