const KEY = 'ladder-quest:st:v1'

function read(): Record<number, string> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<number, string>
  } catch {
    return {}
  }
}

export const loadCode = (level: number): string | undefined => {
  const c = read()[level]
  return typeof c === 'string' ? c : undefined
}

export function saveCode(level: number, code: string | null): void {
  try {
    const all = read()
    if (code === null) delete all[level]
    else all[level] = code
    localStorage.setItem(KEY, JSON.stringify(all))
  } catch {
    // Storage blocked: the code just won't persist.
  }
}
