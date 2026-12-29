import { ADJUST, catalogue, type ItemKind } from './catalog'
import type { Design, Item } from './layout'
import { CATEGORIES, DRAWERS, FAMILIES, familiesFor, fullId, HINGES, isCustom, isDecor, liftsFor, PALETTES, parseValue, PARTS, SLOT_KEYS, upgradeFinish, zoneOf, type Category, type Custom, type FamilyKey, type Fit, type Fitting, type Part, type Slot } from './materials'
import { APPS, isPartNumber, NEEDS, OVERLAYS } from './hardware'
import { isPull } from './pulls'
import { addPartition, HANDLES, isValidOutline, MAX_THICKNESS, MIN_THICKNESS, nextId, partitionProblem, wallsInside, type HandleKey, type Opening, type OpeningKind, type Room } from './room'
import type { Market } from './units'

/** What travels in a link: the room, cabinets and finishes. Never notes, contact details or the old kitchen. */
export type Shared = Pick<Design, 'name' | 'market' | 'room' | 'items' | 'finish'>

const OPENINGS: OpeningKind[] = ['door', 'window', 'opening']
const round = Math.round
const PART_KEYS = Object.keys(PARTS) as Part[]
const FITTINGS: Fitting[] = ['drawers', 'hinges', 'lift']
/** Only a plain web address may travel in a link, since whoever opens it may tap it. */
export const isLink = (v: string) => v.length <= 300 && /^https:\/\/[^\s"'<>\\]+$/.test(v)

/** Packs a design into letters that are safe in a link. */
export function toCode({ name, market, room, items, finish }: Shared): string {
  const more = [finish.pull ?? null, (finish.customs ?? []).map((c) => [c.id, c.category, c.name, c.color, c.thick ?? 0, c.link ?? '']), FITTINGS.map((k) => { const x = finish.fit?.[k]; return x ? [x.code, x.thick ?? 0, x.weight ?? 0, x.load ?? 0, x.length ?? 0, x.overlay ?? null, x.parts ?? [], x.ok ? 1 : 0] : null })]
  const data = [
    3, name.slice(0, 60), market,
    [room.corners.flatMap((c) => [round(c.x), round(c.y)]), room.openSides, round(room.height), room.openings.map((o) => [o.kind, o.wall, round(o.offset), round(o.width), round(o.sill), round(o.height), ...(o.kind === 'door' ? [o.hinge ?? 'left', o.swing ?? 'in', o.handle ?? 'lever'] : [])]), room.source,
      wallsInside(room).map((p) => [round(p.a.x), round(p.a.y), round(p.b.x), round(p.b.y), round(p.thickness)]), Object.entries(room.thickness ?? {}).map(([i, mm]) => [Number(i), round(mm)])],
    items.map((i) => {
      const own = i.own ? [PART_KEYS.map((p) => i.own![p] ?? 0)] : []
      const sizes = i.depth || i.height || own.length ? [round(i.depth ?? 0), round(i.height ?? 0), ...own] : []
      return i.wall === null ? [i.kind, i.width, null, round(i.x), round(i.y), i.turned ? 1 : 0, ...sizes] : [i.kind, i.width, i.wall, round(i.offset), ...(sizes.length ? [0, 0, ...sizes] : [])]
    }),
    [SLOT_KEYS.map((s) => [finish[s], finish.made[s]]), finish.preset, finish.opening, finish.drawers, finish.hinges, finish.lift, ...(finish.pull || finish.customs?.length || finish.fit ? more : [])],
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

  const all = list(finishIn, 9)
  const customs = version === 3 && all.length > 7 ? list(all[7], 40).map(readCustom) : []
  if (new Set(customs.map((c) => c.id)).size !== customs.length) throw new Bad()
  const known = (id: string, category: Category) => customs.some((c) => c.id === id && c.category === category)
  const readPull = (v: unknown) => {
    if (typeof v !== 'string' || !(isPull(v) || (v.endsWith(' x') && known(parseValue(v).id, 'pull')))) throw new Bad()
    return v
  }
  const spec = catalogue(market)
  const items: Item[] = []
  const readOwn = (v: unknown, kind: ItemKind): Pick<Item, 'own'> => {
    const values = list(v, PART_KEYS.length)
    const own: NonNullable<Item['own']> = {}
    values.forEach((value, i) => {
      const part = PART_KEYS[i]!
      if (value === 0) return
      const zone = zoneOf(part, kind, market)
      if (!zone || typeof value !== 'string') throw new Bad()
      if (zone === 'pull') own[part] = readPull(value)
      else {
        const { id, family } = parseValue(value)
        const fine = isCustom(id) ? family === 'x' && known(id, part) : isDecor(id) && familiesFor(zone, id).includes(family)
        if (!fine || value.split(' ').length !== 2) throw new Bad()
        own[part] = value
      }
    })
    if (!Object.keys(own).length) throw new Bad()
    return { own }
  }
  for (const entry of list(itemsIn, 80)) {
    const [k, w, on, a, b, turned, deep = 0, tall = 0, finishes] = list(entry, 9)
    const kind = one(k, Object.keys(spec) as ItemKind[])
    const size = (v: unknown, range?: [number, number]) => (v === 0 ? undefined : range ? whole(v, ...range) : whole(v, 1, 0))
    const [depth, tallness] = [size(deep, ADJUST[kind]?.depth), size(tall, ADJUST[kind]?.height)]
    const base = { id: nextId(kind, items.map((i) => i.id)), kind, width: one(w, spec[kind].widths), ...(depth ? { depth } : null), ...(tallness ? { height: tallness } : null) }
    if ((kind === 'island') !== (on === null)) throw new Bad()
    const own = finishes === undefined ? undefined : readOwn(finishes, kind)
    items.push(on === null
      ? { ...base, ...own, wall: null, offset: 0, x: whole(a, 0, 40000), y: whole(b, 0, 40000), turned: turned === 1 }
      : { ...base, ...own, wall: wall(on), offset: whole(a, 0, 40000), x: 0, y: 0, turned: false })
  }

  const board = (v: unknown): string => {
    const id = typeof v === 'string' ? fullId(v) : ''
    if (!isDecor(id)) throw new Bad()
    return id
  }
  const slotBoard = (v: unknown, slot: Slot) => (typeof v === 'string' && known(v, slot === 'worktop' || slot === 'splashback' ? slot : 'front') ? v : board(v))
  // Links made before December 2026 list four boards and no products.
  const f = version === 1 ? all.slice(3) : all
  const boards = version === 1
    ? { lower: board(all[0]), upper: board(all[1]), worktop: board(all[2]), splashback: board(all[3]) }
    : (Object.fromEntries(list(f[0], 6).map((v, i) => [SLOT_KEYS[i], slotBoard(list(v, 2)[0], SLOT_KEYS[i]!)])) as Record<Slot, string>)
  const made = version === 1 ? undefined : (Object.fromEntries(list(f[0], 6).map((v, i) => [SLOT_KEYS[i], one(list(v, 2)[1], Object.keys(FAMILIES) as FamilyKey[])])) as Record<Slot, FamilyKey>)
  if (made && Object.keys(made).length !== SLOT_KEYS.length) throw new Bad()
  const finish = upgradeFinish({
    ...boards,
    made,
    preset: one(f[1], [null, ...PALETTES.map((p) => p.key)]),
    opening: one(f[2], ['handles', 'push'] as const),
    drawers: one(f[3], DRAWERS.map((d) => d.key)),
    hinges: one(f[4], HINGES.map((h) => h.key)),
    lift: one(f[5], liftsFor(market).map((l) => l.key)),
    ...(version === 3 && all[6] ? { pull: readPull(all[6]) } : null),
    ...(customs.length ? { customs } : null),
    ...(version === 3 && all.length > 8 ? readFits(all[8]) : null),
  })
  return { name: name.trim().slice(0, 60) || 'Shared kitchen', market, room, items, finish }
}

function readCustom(v: unknown): Custom {
  const [id, category, name, color, thick, link] = list(v, 6)
  if (typeof id !== 'string' || !/^custom:[a-z0-9]{1,16}$/.test(id) || typeof name !== 'string' || !name.trim() || typeof color !== 'string' || !/^#[0-9a-f]{6}$/.test(color)) throw new Bad()
  if (typeof link !== 'string' || (link && !isLink(link))) throw new Bad()
  const mm = whole(thick, 0, 200)
  return { id, category: one(category, Object.keys(CATEGORIES) as Category[]), name: name.trim().slice(0, 80), color, ...(mm ? { thick: mm } : null), ...(link ? { link } : null) }
}
function readFits(v: unknown): { fit?: Partial<Record<Fitting, Fit>> } {
  const fit: Partial<Record<Fitting, Fit>> = {}
  list(v, FITTINGS.length).forEach((entry, i) => {
    if (entry === null) return
    const [code, thick, weight, load, length, overlay, parts, ok] = list(entry, 8)
    const amount = (x: unknown, need: 'thick' | 'weight' | 'load' | 'length') => {
      if (x === 0) return null
      if (typeof x !== 'number' || !(x >= NEEDS[need].range[0] && x <= NEEDS[need].range[1])) throw new Bad()
      return { [need]: x }
    }
    const numbers = list(parts, 20).map((p) => { if (typeof p !== 'string' || !isPartNumber(p)) throw new Bad(); return p })
    fit[FITTINGS[i]!] = {
      code: one(code, APPS.map((a) => a.code)), ...amount(thick, 'thick'), ...amount(weight, 'weight'), ...amount(load, 'load'), ...amount(length, 'length'),
      ...(overlay === null ? null : { overlay: one(overlay, Object.keys(OVERLAYS) as (keyof typeof OVERLAYS)[]) }), ...(numbers.length ? { parts: numbers } : null), ...(ok === 1 ? { ok: true as const } : null),
    }
  })
  return Object.keys(fit).length ? { fit } : {}
}
