/** Run-mode guard: refuses Run with errors, like a real controller download. */
export function modeChangeError(run: boolean, canRun: boolean, errorCount: number): string | null {
  if (!run || canRun) return null
  return `Can't go to Run mode: the routine has ${errorCount} error${errorCount === 1 ? '' : 's'}. Fix them first.`
}
