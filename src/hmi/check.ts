import type { CheckResult, TestResult } from '../game/checker'
import { KINDS, kindsOf, type HmiObject, type HmiPlay, type HmiProject, type HmiRequirement } from './types'

interface Placed {
  obj: HmiObject
  screen: string
}

const names = (r: HmiRequirement) =>
  kindsOf(r)
    .map((k) => KINDS[k].name.toLowerCase())
    .join(' or ')

/** Problems that make a screen design broken no matter what the level asks for. */
export function screenProblems(project: HmiProject, play: Pick<HmiPlay, 'tags'>): string[] {
  const problems: string[] = []
  const screenNames = new Set(project.screens.map((s) => s.name))
  for (const screen of project.screens) {
    for (const obj of screen.objects) {
      const what = `The ${KINDS[obj.kind].name.toLowerCase()}${obj.label ? ` “${obj.label}”` : ''} on the ${screen.name} screen`
      if (obj.kind === 'nav') {
        if (!obj.target || !screenNames.has(obj.target)) problems.push(`${what} doesn’t open a screen yet. Pick one.`)
        continue
      }
      if (!obj.tag) {
        problems.push(`${what} isn’t tied to a tag yet.`)
        continue
      }
      const tag = play.tags.find((t) => t.name === obj.tag)
      if (!tag) {
        problems.push(`${what} is tied to ${obj.tag}, which doesn’t exist.`)
        continue
      }
      if (!KINDS[obj.kind].types.includes(tag.type)) {
        problems.push(`${what} needs a ${KINDS[obj.kind].types.join(' or ')} tag, but ${obj.tag} is a ${tag.type}.`)
        continue
      }
      if (KINDS[obj.kind].writes && tag.io !== 'internal') {
        problems.push(
          `${what} writes to ${obj.tag}, which is a real ${tag.io}. The controller overwrites it every scan, so the write would be lost. HMI writes go to internal tags.`,
        )
      }
      if (obj.min !== undefined && obj.max !== undefined && obj.min >= obj.max) problems.push(`${what} has a min that isn’t below its max.`)
    }
  }
  return problems
}

function checkRequirement(r: HmiRequirement, placed: Placed[]): TestResult {
  const kinds = kindsOf(r)
  const tied = placed.filter(({ obj }) => (r.tag === undefined || obj.tag === r.tag) && (r.target === undefined || obj.target === r.target))
  const matches = tied.filter(({ obj }) => kinds.includes(obj.kind))

  if (matches.length === 0) {
    const wrongKind = tied.find(({ obj }) => obj.kind !== 'nav' || r.target === undefined)
    if (r.tag && wrongKind) {
      return {
        name: r.name,
        passed: false,
        message: `${r.fail} You have a ${KINDS[wrongKind.obj.kind].name.toLowerCase()} tied to ${r.tag}, but this needs a ${names(r)}.`,
      }
    }
    return { name: r.name, passed: false, message: r.fail }
  }

  const onScreen = r.screen ? matches.filter((m) => m.screen === r.screen) : matches
  if (onScreen.length === 0) {
    return { name: r.name, passed: false, message: `It’s on the ${matches[0].screen} screen, but it belongs on the ${r.screen} screen.` }
  }

  const issues = (obj: HmiObject): string | undefined => {
    if (r.min !== undefined && obj.min !== r.min) return `Set its minimum to ${r.min}.`
    if (r.max !== undefined && obj.max !== r.max) return `Set its maximum to ${r.max}.`
    if (r.security && (obj.security ?? 'operator') !== r.security)
      return r.security === 'maintenance'
        ? 'Operators shouldn’t be able to use it. Set its security to Maintenance.'
        : 'Operators need to use it. Set its security to Operator.'
    if (r.message && !obj.message?.trim()) return 'Give it a message, so the operator knows what’s wrong.'
    return undefined
  }
  const best = onScreen.find(({ obj }) => !issues(obj)) ?? onScreen[0]
  const issue = issues(best.obj)
  return issue ? { name: r.name, passed: false, message: issue } : { name: r.name, passed: true }
}

/** Checks a screen design against a level's requirements. */
export function checkHmi(project: HmiProject, play: Pick<HmiPlay, 'tags' | 'requirements'>): CheckResult {
  const problems = screenProblems(project, play)
  if (problems.length > 0) return { passed: false, problems, results: [] }
  const placed = project.screens.flatMap((s) => s.objects.map((obj) => ({ obj, screen: s.name })))
  const results = play.requirements.map((r) => checkRequirement(r, placed))
  return { passed: results.every((r) => r.passed), problems: [], results }
}
