import { catalogue, specOf } from './catalog'
import type { Item } from './layout'
import { FAMILIES, familiesFor, isCustom, isPart, materialOf, parseValue, PARTS, SLOTS, thicknessOf, valueLabel, valueOn, withBoard, zoneOf, zoneValue, type Custom, type Finish, type Part, type Slot } from './materials'
import { wallName, type Room } from './room'
import { formatLength, type Market } from './units'

export type Scope = 'one' | 'run' | 'zone'
/** What finishes are set on: the kitchen's own, and the cabinets that differ from it. */
export interface Paint {
  finish: Finish
  items: Item[]
}
interface Place {
  room: Room
  market: Market
}

/** The cabinets a change would reach, starting from one of them. */
export function inScope({ room, market }: Place, items: Item[], item: Item, part: Part, scope: Scope): Item[] {
  const zone = zoneOf(part, item.kind, market)
  const has = items.filter((i) => zoneOf(part, i.kind, market) === zone)
  if (scope === 'one' || !zone) return [item]
  if (scope === 'zone') return has
  if (item.wall === null) return [item]
  // Side by side on one wall, at the same level. An appliance without this surface still joins the run.
  const { group } = catalogue(market)[item.kind]
  const row = items.filter((i) => i.wall === item.wall && catalogue(market)[i.kind].group === group).sort((a, b) => a.offset - b.offset)
  let run: Item[] = []
  for (const i of row) {
    const last = run[run.length - 1]
    if (last && i.offset - (last.offset + last.width) > 5) {
      if (run.some((r) => r.id === item.id)) break
      run = []
    }
    run.push(i)
  }
  return run.filter((i) => has.some((h) => h.id === i.id))
}

const ALL: Record<Slot | 'pull', string> = { lower: 'All base cabinets', island: 'All islands', upper: 'All wall cabinets', tall: 'All tall cabinets', worktop: 'All worktops', splashback: 'All splashbacks', pull: 'Every cabinet' }
/** The choices of reach worth offering, with what each one covers. */
export function scopes(place: Place, items: Item[], item: Item, part: Part): { scope: Scope; label: string; items: Item[] }[] {
  const zone = zoneOf(part, item.kind, place.market)
  if (!zone) return []
  const reach = (scope: Scope) => inScope(place, items, item, part, scope)
  const [run, all] = [reach('run'), reach('zone')]
  const count = (n: number) => `${n} ${n === 1 ? 'cabinet' : 'cabinets'}`
  return [
    { scope: 'one' as const, label: `This ${catalogue(place.market)[item.kind].name.toLowerCase()}`, items: [item] },
    ...(run.length > 1 && run.length < all.length ? [{ scope: 'run' as const, label: `This run on ${wallName(item.wall!, place.room)}, ${count(run.length)}`, items: run }] : []),
    ...(all.length > 1 ? [{ scope: 'zone' as const, label: `${ALL[zone]}, ${all.length}`, items: all }] : []),
  ]
}

const without = (item: Item, part: Part): Item => {
  if (!item.own?.[part]) return item
  const { [part]: _, ...own } = item.own
  const { own: __, ...rest } = item
  return Object.keys(own).length ? { ...rest, own } : rest
}
/** Sets one surface. A whole zone changes the kitchen's own finish; anything less is kept on the cabinets. */
export function assign(place: Place, { finish, items }: Paint, item: Item, part: Part, value: string, scope: Scope): Paint {
  const zone = zoneOf(part, item.kind, place.market)
  if (!zone) return { finish, items }
  const all = inScope(place, items, item, part, 'zone')
  const reach = new Set(inScope(place, items, item, part, scope).map((i) => i.id))
  if (reach.size === all.length) return { finish: setZone(finish, zone, value), items: items.map((i) => (reach.has(i.id) ? without(i, part) : i)) }
  return { finish, items: items.map((i) => (!reach.has(i.id) ? i : value === zoneValue(finish, zone) ? without(i, part) : { ...i, own: { ...i.own, [part]: value } })) }
}
export function setZone(finish: Finish, zone: Slot | 'pull', value: string): Finish {
  if (zone === 'pull') return { ...finish, pull: value, opening: 'handles', preset: finish.pull === value ? finish.preset : null }
  const { id, family } = parseValue(value)
  return withBoard(finish, zone, id, family)
}
/** A palette on a kitchen that already stands: every surface takes it, and no cabinet moves or changes size. */
export const repaint = (items: Item[]): Item[] => items.map((i) => (i.own ? (({ own: _, ...rest }) => rest)(i) : i))

export const addCustom = (finish: Finish, custom: Custom): Finish => ({ ...finish, customs: [...(finish.customs ?? []).filter((c) => c.id !== custom.id), custom] })
/** Drops things the person added for a surface and no longer uses anywhere. */
export function tidy({ finish, items }: Paint): Paint {
  if (!finish.customs) return { finish, items }
  const used = new Set([...Object.keys(SLOTS).map((s) => finish[s as Slot]), finish.pull ? parseValue(finish.pull).id : '', ...items.flatMap((i) => Object.values(i.own ?? {}).map((v) => parseValue(v).id))])
  const customs = finish.customs.filter((c) => !isPart(c.category) || used.has(c.id))
  return customs.length === finish.customs.length ? { finish, items } : { finish: { ...finish, customs }, items }
}

/** The value a board would have on this surface, in its usual product or the one asked for. */
export function valueFor(finish: Finish, part: Part, slot: Slot, id: string, family?: string): string {
  if (isCustom(id)) return `${id} x`
  if (part === 'pull') return id
  const can = familiesFor(slot, id)
  return `${id} ${can.find((f) => f === family) ?? can[0] ?? materialOf(finish, id).families[0]}`
}

/** What a person should know before a worktop or board changes. Sizes are always said, never changed quietly. */
export function cautions({ market }: Place, finish: Finish, part: Part, value: string, reach: Item[], was: Finish = finish, saved: Item[] = reach): string[] {
  if (part === 'pull') return []
  const mm = (v: number) => formatLength(v, market)
  const out: string[] = []
  const d = materialOf(finish, parseValue(value).id)
  if (part === 'worktop') {
    const next = thicknessOf(finish, value)
    const before = [...new Set(reach.map((i) => thicknessOf(was, valueOn(was, saved.find((b) => b.id === i.id) ?? i, part, market)!)))]
    const height = mm(catalogue(market).base.height)
    if (next === undefined) out.push(`Its thickness is not known yet. The drawing shows ${mm(20)}, and the worktop height stays at ${height}.`)
    else if (before.length > 1 || before[0] !== next) out.push(`Thickness changes from ${before.map((b) => (b === undefined ? 'not known' : mm(b))).join(' and ')} to ${mm(next)}. The worktop height stays at ${height}, so the cabinets below adjust.`)
    const { family } = parseValue(value)
    const most = family in FAMILIES ? (FAMILIES[family] as { deep?: number }).deep : undefined
    const deepest = Math.max(...reach.map((i) => specOf(market, i).depth))
    if (most && deepest > most) out.push(`It is sold up to ${mm(most)} deep. This needs ${mm(deepest)}, so it would have a join.`)
  }
  if (d.reference) out.push('This is a design reference. We still have to find its sizes and a supplier.')
  return out
}

/** Names a set of cabinets by where they stand. */
export function whereIs({ room, market }: Place, items: Item[]): string {
  const names = (list: Item[]) => {
    const counts = new Map<string, number>()
    for (const i of list) counts.set(catalogue(market)[i.kind].name, (counts.get(catalogue(market)[i.kind].name) ?? 0) + 1)
    return [...counts].map(([name, n]) => (n > 1 ? `${n} x ${name.toLowerCase()}` : name.toLowerCase())).join(', ')
  }
  const sides = [...new Set(items.map((i) => i.wall))]
  const text = sides.map((w) => (w === null ? 'island' : `${wallName(w, room)}: ${names(items.filter((i) => i.wall === w).sort((a, b) => a.offset - b.offset))}`)).join('; ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

export interface OwnGroup {
  key: `own:${Part}:${string}`
  part: Part
  value: string
  slot: Slot | 'pull'
  items: Item[]
}
/** Finishes chosen for part of a zone, one entry for each different one. */
export function ownGroups(market: Market, items: Item[]): OwnGroup[] {
  const groups = new Map<string, OwnGroup>()
  for (const item of items) for (const part of Object.keys(PARTS) as Part[]) {
    const value = item.own?.[part]
    const slot = value && zoneOf(part, item.kind, market)
    if (!slot) continue
    const key = `own:${part}:${value}` as const
    const group = groups.get(key) ?? { key, part, value, slot, items: [] }
    group.items.push(item)
    groups.set(key, group)
  }
  return [...groups.values()]
}
/** The cabinets that take this zone's finish as it is. */
export const inZone = (market: Market, items: Item[], zone: Slot | 'pull') => {
  const part = zone === 'worktop' || zone === 'splashback' || zone === 'pull' ? zone : 'front'
  const all = items.filter((i) => zoneOf(part, i.kind, market) === zone)
  return { part: part as Part, all, plain: all.filter((i) => !i.own?.[part as Part]) }
}

/** The surfaces a palette would change, for the person to see before they agree. */
export function changes(market: Market, now: Paint, next: Finish): { zone: Slot | 'pull'; label: string; from: string; to: string; color: string; note?: string }[] {
  const mm = (v?: number) => (v === undefined ? 'thickness not known' : formatLength(v, market))
  return ([...Object.keys(SLOTS), 'pull'] as (Slot | 'pull')[]).flatMap((zone) => {
    const { part, all } = inZone(market, now.items, zone)
    if (!all.length || (zone === 'pull' && next.opening === 'push')) return []
    const values = [...new Set(all.map((i) => valueOn(now.finish, i, part, market)!))]
    const to = zoneValue(next, zone)
    if (values.length === 1 && values[0] === to) return []
    const label = valueLabel(next, part, to)
    const thick = [...new Set(values.map((v) => thicknessOf(now.finish, v)))]
    return [{
      zone, label: zone === 'pull' ? 'Handles' : SLOTS[zone], from: zone === 'pull' && !now.finish.pull && values.length === 1 ? 'not chosen yet' : values.map((v) => valueLabel(now.finish, part, v).name).join(', '), to: label.name, color: label.color,
      ...(zone === 'worktop' && (thick.length > 1 || thick[0] !== thicknessOf(next, to)) ? { note: `Thickness changes from ${thick.map(mm).join(' and ')} to ${mm(thicknessOf(next, to))}. The worktop height stays the same.` } : null),
    }]
  })
}
