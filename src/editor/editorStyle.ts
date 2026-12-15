import { useSyncExternalStore } from 'react'

/**
 * Which ladder editor to show. "pro" looks and works like a Logix-style
 * editor (white sheet, box instructions, controller organizer, tag
 * monitor). "friendly" is the original big-button beginner editor.
 */
export type EditorStyle = 'pro' | 'friendly'

export interface EditorPrefs {
  style: EditorStyle
  /** Pro editor: show the beginner name ("Is it on?") under each instruction. */
  friendlyNames: boolean
}

const KEY = 'ladder-quest.editor'
const DEFAULTS: EditorPrefs = { style: 'pro', friendlyNames: true }
const listeners = new Set<() => void>()

function read(): EditorPrefs {
  try {
    const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(KEY)
    return raw ? { ...DEFAULTS, ...(JSON.parse(raw) as Partial<EditorPrefs>) } : DEFAULTS
  } catch {
    return DEFAULTS
  }
}

let current = read()

export function setEditorPrefs(change: Partial<EditorPrefs>) {
  current = { ...current, ...change }
  try {
    localStorage.setItem(KEY, JSON.stringify(current))
  } catch {
    // Private mode or storage full: keep the choice for this visit only.
  }
  listeners.forEach((l) => l())
}

export function useEditorPrefs(): EditorPrefs {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => current,
    () => DEFAULTS,
  )
}
