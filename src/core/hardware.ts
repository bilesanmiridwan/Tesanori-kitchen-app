import { APPLICATIONS, GROUPS, PARTS } from './blum'
import { specOf } from './catalog'
import type { Design } from './layout'
import { doorsAcross, DRAWERS, hingeFor, HINGES, LIFTS, liftsFor, slotOf, type Finish, type Fit, type Fitting } from './materials'
import { formatLength } from './units'

/** One use of a Blum product, as its manual lists them. The web code opens it in Blum's configurator. It is not a part number. */
export interface Application {
  code: string
  group: string
  name: string
  context: string
  order: string
  planning: string
  limits: { h?: number; w?: number; kg?: number; load?: number; side?: [number, number]; width?: [number, number] }
}
export const APPS: Application[] = APPLICATIONS.trim().split('\n').map((line) => {
  // The context can hold a bar of its own, so it is what is left between the fixed fields.
  const cells = line.split('|')
  const [code, group, name] = cells as [string, string, string]
  const [order, planning, limits] = cells.slice(-3) as [string, string, string]
  return {
    code, group: GROUPS[Number(group)]!, name, context: cells.slice(3, -3).map((c) => c.trim()).join(' or '), order, planning,
    limits: Object.fromEntries(limits.split(';').filter(Boolean).map((l) => {
      const [key, value] = l.split('=') as [string, string]
      return [key, value.includes('-') ? value.split('-').map(Number) : Number(value)]
    })),
  }
})

let index: Map<string, string> | undefined
const parts = () => (index ??= new Map(PARTS.trim().split('\n').map((l) => l.split(' ') as [string, string])))
/** Looks a reference up in Blum's own part index. An exact match comes first. */
export function findParts(text: string, most = 8): { part: string; pages: string }[] {
  const q = text.replace(/\s/g, '').toUpperCase()
  if (q.length < 3) return []
  return [...parts()].filter(([part]) => part.toUpperCase().includes(q)).sort(([a], [b]) => a.length - b.length || a.localeCompare(b)).slice(0, most).map(([part, pages]) => ({ part, pages }))
}
export const isPartNumber = (part: string) => parts().has(part)

/** The applications of the family that was chosen. */
export function applications(finish: Finish, kind: Fitting): Application[] {
  const push = finish.opening === 'push'
  if (kind === 'hinges') return APPS.filter((a) => (hingeFor(finish) === 'modul' ? a.group === 'MODUL' : a.group.startsWith('CLIP top')))
  if (kind === 'lift') {
    const name = LIFTS.find((l) => l.key === finish.lift)!.name
    return APPS.filter((a) => a.group === name)
  }
  const name = DRAWERS.find((d) => d.key === finish.drawers)!.name
  if (finish.drawers === 'tandem' || finish.drawers === 'movento') return APPS.filter((a) => (push ? a.group.startsWith('TIP-ON') && a.name.startsWith(name) : a.group === name))
  return APPS.filter((a) => a.group === name)
}
/** The one that was picked, or the usual one for this family. */
export function applicationOf(finish: Finish, kind: Fitting): Application | undefined {
  const list = applications(finish, kind)
  const usual = kind === 'hinges' ? HINGES.find((h) => h.key === hingeFor(finish))!.blum : kind === 'lift' ? LIFTS.find((l) => l.key === finish.lift)!.blum : DRAWERS.find((d) => d.key === finish.drawers)![finish.opening === 'push' ? 'tipOn' : 'blum']
  return list.find((a) => a.code === finish.fit?.[kind]?.code) ?? list.find((a) => a.code === usual?.[0])
}

export type Need = 'thick' | 'weight' | 'load' | 'length' | 'overlay'
export const NEEDS: Record<Need, { label: string; unit: 'mm' | 'kg' | ''; note: string; range: [number, number] }> = {
  thick: { label: 'Front thickness', unit: 'mm', note: 'With its board and any profile.', range: [3, 60] },
  weight: { label: 'Weight of one front', unit: 'kg', note: 'With its handle.', range: [0.1, 200] },
  load: { label: 'Load in each drawer', unit: 'kg', note: 'What it will hold when full.', range: [1, 200] },
  length: { label: 'Runner length', unit: 'mm', note: 'From the clear depth inside the cabinet.', range: [200, 800] },
  overlay: { label: 'How the door sits', unit: '', note: 'Over the cabinet side, over half of it, or inside it.', range: [0, 0] },
}
const ASKED: Record<Fitting, Need[]> = { drawers: ['length', 'load', 'thick'], hinges: ['overlay', 'thick', 'weight'], lift: ['weight', 'thick'] }
export const OVERLAYS = { full: 'Over the side', half: 'Over half', inset: 'Inside' } as const

/** The heaviest load published for each drawer family. */
const MOST_LOAD = { tandem: 30, movento: 70, merivobox: 70, legrabox: 70 }

export interface FitCheck {
  /** Read from the model, so nobody has to type them. */
  known: { label: string; value: string }[]
  needs: Need[]
  missing: Need[]
  /** Why it cannot be right as it stands. */
  problems: string[]
}
/** What Blum's planning pages ask for, what the model already answers, and what is still open. Never a promise that it fits. */
export function checkFit(design: Pick<Design, 'items' | 'market' | 'finish'>, kind: Fitting): FitCheck | null {
  const { items, market, finish } = design
  const app = applicationOf(finish, kind)
  const of = items.filter((i) => (kind === 'drawers' ? i.kind === 'drawers' : kind === 'lift' ? i.kind === 'wall' && i.width >= 600 : !!slotOf(i.kind, market) && i.kind !== 'drawers' && i.kind !== 'dishwasher'))
  if (!app || !of.length || (kind === 'lift' && !liftsFor(market).some((l) => l.key === finish.lift && l.key !== 'doors'))) return null
  const mm = (v: number) => formatLength(v, market)
  const range = (list: number[]) => [...new Set(list)].sort((a, b) => a - b).map(mm).join(', ')
  const spec = (i: (typeof of)[number]) => specOf(market, i)
  const fit: Partial<Fit> = finish.fit?.[kind]?.code === app.code ? finish.fit[kind]! : {}
  const known = [
    { label: 'Cabinet width', value: range(of.map((i) => i.width)) },
    ...(kind === 'drawers' ? [{ label: 'Cabinet depth', value: range(of.map((i) => spec(i).depth)) }] : [{ label: 'Cabinet height', value: range(of.map((i) => spec(i).height)) }]),
    ...(kind === 'hinges' ? [{ label: 'Door width', value: range(of.map((i) => Math.round(i.width / doorsAcross(i.width)))) }] : []),
  ]
  const problems: string[] = []
  const { limits } = app
  const [widest, tallest] = [Math.max(...of.map((i) => i.width)), Math.max(...of.map((i) => spec(i).height))]
  if (limits.w && widest > limits.w) problems.push(`Blum lists it for cabinets up to ${mm(limits.w)} wide. Yours go up to ${mm(widest)}.`)
  if (limits.h && tallest > limits.h) problems.push(`Blum lists it for cabinets up to ${mm(limits.h)} high. Yours go up to ${mm(tallest)}.`)
  if (limits.width && of.some((i) => i.width < limits.width![0] || i.width > limits.width![1])) problems.push(`Blum lists it for cabinets ${mm(limits.width[0])} to ${mm(limits.width[1])} wide. Yours are ${range(of.map((i) => i.width))}.`)
  if (limits.kg && fit.weight && fit.weight > limits.kg) problems.push(`Blum lists it for fronts up to ${limits.kg} kg. Yours weighs ${fit.weight} kg.`)
  if (kind === 'drawers') {
    const most = limits.load ?? MOST_LOAD[finish.drawers]
    if (fit.load && fit.load > most) problems.push(`This family holds up to ${most} kg. You need ${fit.load} kg.`)
    const shallow = Math.min(...of.map((i) => spec(i).depth))
    if (fit.length && fit.length >= shallow) problems.push(`A ${mm(fit.length)} runner is too long for a cabinet ${mm(shallow)} deep.`)
  }
  const needs = ASKED[kind]
  return { known, needs, missing: needs.filter((n) => fit[n] === undefined), problems }
}
/** In one line, for the schedule and the quote. */
export function fitLine(design: Pick<Design, 'items' | 'market' | 'finish'>, kind: Fitting): string {
  const check = checkFit(design, kind)
  if (!check) return ''
  if (check.problems.length) return `Fit problem: ${check.problems.join(' ')}`
  if (check.missing.length) return `Fit not confirmed. Still needed: ${check.missing.map((n) => NEEDS[n].label.toLowerCase()).join(', ')}.`
  return design.finish.fit?.[kind]?.ok ? 'Measurements given and checked by the customer. The studio checks them against Blum’s planning pages.' : 'Fit not confirmed yet.'
}
export const fitting = (finish: Finish, kind: Fitting) => (applicationOf(finish, kind)?.code === finish.fit?.[kind]?.code ? finish.fit?.[kind] : undefined)
