import { ADJUST, catalogue, type ItemKind } from './catalog'
import type { Design, Item } from './layout'
import { DRAWERS, FAMILIES, fullId, HINGES, isDecor, liftsFor, PRESETS, SLOT_KEYS, upgradeFinish, type FamilyKey, type Slot } from './materials'
import { addPartition, HANDLES, isValidOutline, MAX_THICKNESS, MIN_THICKNESS, nextId, partitionProblem, wallsInside, type HandleKey, type Opening, type OpeningKind, type Room } from './room'
import type { Market } from './units'

/** What travels in a link: the room, cabinets and finishes. Never notes, contact details or the old kitchen. */
export type Shared = Pick<Design, 'name' | 'market' | 'room' | 'items' | 'finish'>

const OPENINGS: OpeningKind[] = ['door', 'window', 'opening']
const round = Math.round

/** Packs a design into letters that are safe in a link. */
export function toCode({ name, market, room, items, finish }: Shared): string {
  const data = [
    3, name.slice(0, 60), market,
    [room.corners.flatMap((c) => [round(c.x), round(c.y)]), room.openSides, round(room.height), room.openings.map((o) => [o.kind, o.wall, round(o.offset), round(o.width), round(o.sill), round(o.height), ...(o.kind === 'door' ? [o.hinge ?? 'left', o.swing ?? 'in', o.handle ?? 'lever'] : [])]), room.source,
      wallsInside(room).map((p) => [round(p.a.x), round(p.a.y), round(p.b.x), round(p.b.y), round(p.thickness)]), Object.entries(room.thickness ?? {}).map(([i, mm]) => [Number(i), round(mm)])],
    items.map((i) => {
      const sizes = i.depth || i.height ? [round(i.depth ?? 0), round(i.height ?? 0)] : []
      return i.wall === null ? [i.kind, i.width, null, round(i.x), round(i.y), i.turned ? 1 : 0, ...sizes] : [i.kind, i.width, i.wall, round(i.offset), ...(sizes.length ? [0, 0, ...sizes] : [])]
    }),
    [SLOT_KEYS.map((s) => [finish[s], finish.made[s]]), finish.preset, finish.opening, finish.drawers, finish.hinges, finish.lift],
  ]
  const bytes = encodeURIComponent(JSON.stringify(data)).replace(/%([0-9A-F]{2})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)))
  return btoa(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** Reads a link made by anyone, so every value is checked. Null when it is broken or not ours. */
export function fromCode(code: string): Shared | null {
  try {
    if (code.length > 12000) return null
    const bytes = atob(code.replace(/-/g, '+').replace(/_/g, '/'))
    return read(JSON.parse(decodeURIComponent(Array.from(bytes, (c) => `%${c.charCodeAt(0).toString(16).padStart(2, '0')}`).join(''))))
  } catch {
    return null
  }
}

class Bad extends Error {}
const list = (v: unknown, most: number): unknown[] => {
  if (!Array.isArray(v) || v.length > most) throw new Bad()
  return v
}
const whole = (v: unknown, min: number, max: number): number => {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < min || v > max) throw new Bad()
  return v
}
const one = <T,>(v: unknown, of: readonly T[]): T => {
  if (!of.includes(v as T)) throw new Bad()
  return v as T
}

function read(value: unknown): Shared {
  const [version, name, place, roomIn, itemsIn, finishIn] = list(value, 6)
  one(version, [1, 2, 3])
  if (typeof name !== 'string') throw new Bad()
  const market = one<Market>(place, ['NG', 'US'])

  const [flat, open, height, holes, source, inside = [], thick = []] = list(roomIn, 7)
  const numbers = list(flat, 48).map((v) => whole(v, 0, 40000))
  const corners = Array.from({ length: Math.floor(numbers.length / 2) }, (_, i) => ({ x: numbers[i * 2]!, y: numbers[i * 2 + 1]! }))
  if (!isValidOutline(corners)) throw new Bad()
  const side = (v: unknown) => whole(v, 0, corners.length - 1)
  const added = list(inside, 20).map((v) => list(v, 5))
  const wall = (v: unknown) => whole(v, 0, corners.length + added.length * 2 - 1)
  const openings: Opening[] = []
  for (const hole of list(holes, 24)) {
    const [kind, on, offset, width, sill, tall, hinge, swing, handle] = list(hole, 9)
    const door = kind === 'door' && hinge !== undefined ? { hinge: one(hinge, ['left', 'right'] as const), swing: one(swing, ['in', 'out'] as const), handle: one(handle, Object.keys(HANDLES) as HandleKey[]) } : null
    openings.push({ id: nextId('shared', openings.map((o) => o.id)), kind: one(kind, OPENINGS), wall: wall(on), offset: whole(offset, 0, 40000), width: whole(width, 100, 20000), sill: whole(sill, 0, 5000), height: whole(tall, 100, 6000), ...door })
  }
  let room: Room = { corners, openSides: list(open, 24).map(side), height: whole(height, 1800, 6000), openings, existing: [], source: one(source, ['scan', 'measured', 'sample'] as const) }
  for (const p of added) {
    const [ax, ay, bx, by] = p.map((v) => whole(v, 0, 40000)) as [number, number, number, number]
    room = addPartition(room, { id: nextId('partition', wallsInside(room).map((x) => x.id)), a: { x: ax, y: ay }, b: { x: bx, y: by }, thickness: whole(p[4], MIN_THICKNESS, MAX_THICKNESS) })
  }
  if (wallsInside(room).some((p) => Math.hypot(p.b.x - p.a.x, p.b.y - p.a.y) < 100 || partitionProblem(room, p))) throw new Bad()
  const widths = list(thick, 24).map((v) => list(v, 2)).map(([i, mm]) => [side(i), whole(mm, MIN_THICKNESS, MAX_THICKNESS)] as const)
  if (widths.length) room = { ...room, thickness: Object.fromEntries(widths) }

  const spec = catalogue(market)
  const items: Item[] = []
  for (const entry of list(itemsIn, 80)) {
    const [k, w, on, a, b, turned, deep = 0, tall = 0] = list(entry, 8)
    const kind = one(k, Object.keys(spec) as ItemKind[])
    const own = (v: unknown, range?: [number, number]) => (v === 0 ? undefined : range ? whole(v, ...range) : whole(v, 1, 0))
    const [depth, tallness] = [own(deep, ADJUST[kind]?.depth), own(tall, ADJUST[kind]?.height)]
    const base = { id: nextId(kind, items.map((i) => i.id)), kind, width: one(w, spec[kind].widths), ...(depth ? { depth } : null), ...(tallness ? { height: tallness } : null) }
    if ((kind === 'island') !== (on === null)) throw new Bad()
    items.push(on === null
      ? { ...base, wall: null, offset: 0, x: whole(a, 0, 40000), y: whole(b, 0, 40000), turned: turned === 1 }
      : { ...base, wall: wall(on), offset: whole(a, 0, 40000), x: 0, y: 0, turned: false })
  }

  const board = (v: unknown): string => {
    const id = typeof v === 'string' ? fullId(v) : ''
    if (!isDecor(id)) throw new Bad()
    return id
  }
  // Links made before December 2026 list four boards and no products.
  const all = list(finishIn, 9)
  const f = version === 1 ? all.slice(3) : all
  const boards = version === 1
    ? { lower: board(all[0]), upper: board(all[1]), worktop: board(all[2]), splashback: board(all[3]) }
    : (Object.fromEntries(list(f[0], 6).map((v, i) => [SLOT_KEYS[i], board(list(v, 2)[0])])) as Record<Slot, string>)
  const made = version === 1 ? undefined : (Object.fromEntries(list(f[0], 6).map((v, i) => [SLOT_KEYS[i], one(list(v, 2)[1], Object.keys(FAMILIES) as FamilyKey[])])) as Record<Slot, FamilyKey>)
  if (made && Object.keys(made).length !== SLOT_KEYS.length) throw new Bad()
  const finish = upgradeFinish({
    ...boards,
    made,
    preset: one(f[1], [null, ...PRESETS.map((p) => p.key)]),
    opening: one(f[2], ['handles', 'push'] as const),
    drawers: one(f[3], DRAWERS.map((d) => d.key)),
    hinges: one(f[4], HINGES.map((h) => h.key)),
    lift: one(f[5], liftsFor(market).map((l) => l.key)),
  })
  return { name: name.trim().slice(0, 60) || 'Shared kitchen', market, room, items, finish }
}
