import type { NetProject } from './types'

const KEY = 'ladder-quest:net:v1'

function read(): Record<number, NetProject> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<number, NetProject>
  } catch {
    return {}
  }
}

/** The player's network setup for a level, if they've saved one. */
export function loadNet(level: number): NetProject | undefined {
  const p = read()[level]
  return p && Array.isArray(p.devices) && Array.isArray(p.io) ? p : undefined
}

export function saveNet(level: number, project: NetProject | null): void {
  try {
    const all = read()
    if (project) all[level] = project
    else delete all[level]
    localStorage.setItem(KEY, JSON.stringify(all))
  } catch {
    // Storage blocked: the setup just won't persist.
  }
}
