import type { Program } from '../engine'

/** What the player has done, saved in the browser so it survives a reload. */
export interface Progress {
  completed: number[]
  /** Work in progress for each level, by level number. */
  programs: Record<number, Program>
}

const KEY = 'ladder-quest:progress:v1'
const EMPTY: Progress = { completed: [], programs: {} }

/** Storage to use; swapped out in tests. */
export interface Store {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

function defaultStore(): Store | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null // e.g. storage blocked by privacy settings
  }
}

export function loadProgress(store: Store | null = defaultStore()): Progress {
  try {
    const raw = store?.getItem(KEY)
    if (!raw) return EMPTY
    const parsed = JSON.parse(raw) as Partial<Progress>
    return { completed: parsed.completed ?? [], programs: parsed.programs ?? {} }
  } catch {
    return EMPTY
  }
}

function save(progress: Progress, store: Store | null) {
  try {
    store?.setItem(KEY, JSON.stringify(progress))
  } catch {
    // Storage full or blocked: progress just won't persist.
  }
}

export function markComplete(level: number, store: Store | null = defaultStore()): Progress {
  const p = loadProgress(store)
  if (p.completed.includes(level)) return p
  const next = { ...p, completed: [...p.completed, level].sort((a, b) => a - b) }
  save(next, store)
  return next
}

export function saveProgram(level: number, program: Program | null, store: Store | null = defaultStore()): void {
  const p = loadProgress(store)
  const programs = { ...p.programs }
  if (program) programs[level] = program
  else delete programs[level]
  save({ ...p, programs }, store)
}
