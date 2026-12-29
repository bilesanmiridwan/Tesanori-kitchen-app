import { catalogue, specOf, type ItemKind, type Spec } from './catalog'
import { distanceToSegment, hostOf, insideOutline, keepPlace, nextId, OPENING_NAMES, openingsOn, outline, overlaps, slab, wallName, walls, wallsInside, type Point, type Room, type Wall } from './room'
import type { ChoiceKey, Finish, Part } from './materials'
import { formatLength, type Market } from './units'

export interface Item {
  id: string
  kind: ItemKind
  width: number
  /** Its own depth and height, when they differ from the catalogue. */
  depth?: number
  height?: number
  /** Host wall, or null for an island. */
  wall: number | null
  /** Along the host wall from its first corner. */
  offset: number
  /** Island centre and quarter turn. */
  x: number
  y: number
  turned: boolean
  /** Finishes chosen for this cabinet alone, in place of its zone's. */
  own?: Partial<Record<Part, string>>
}
/** Something on the moodboard. Places are parts of the board's width, so it looks the same at any size. */
export interface Tile {
  ref: string
  x: number
  y: number
  w: number
  h: number
}
export interface Mood {
  tiles: Tile[]
  /** Taken off the board by the person. */
  hidden: string[]
}
/** A saved alternative: its finishes, those of single cabinets, and its board. */
export interface Option {
  id: string
  name: string
  finish: Finish
  own: Record<string, NonNullable<Item['own']>>
  mood?: Mood
}
export interface Picture {
  id: string
  name: string
  /** A small JPEG as a data address, so it stays on this device. */
  image: string
  /** Width over height. */
  ratio: number
}
export interface Design {
  id: string
  name: string
  market: Market
  room: Room
  items: Item[]
  finish: Finish
  notes: string
  updated: string
  /** The value each material had when the person confirmed it. */
  sure?: Partial<Record<ChoiceKey, string>>
  mood?: Mood
  options?: Option[]
  pictures?: Picture[]
  /** When a quote request was last opened in email or WhatsApp. */
  asked?: string
}
/** A placed item as a rectangle on plan: back-left corner, axes and size. */
export interface Footprint {
  item: Item
  spec: Spec
  origin: Point
  u: Point
  v: Point
  width: number
  depth: number
  corners: Point[]
  centre: Point
}

const STEP = 25

const footprints = new WeakMap<Item, { room: Room; market: Market; value: Footprint }>()

/** Where an item stands. Items are never changed in place, so the last answer for each is kept. */
export function footprint(room: Room, market: Market, item: Item): Footprint {
  const known = footprints.get(item)
  if (known && known.room === room && known.market === market) return known.value
  const value = buildFootprint(room, market, item)
  footprints.set(item, { room, market, value })
  return value
}

function buildFootprint(room: Room, market: Market, item: Item): Footprint {
  const spec = specOf(market, item)
  let origin: Point
  let u: Point
  let v: Point
  if (item.wall === null) {
    u = item.turned ? { x: 0, y: 1 } : { x: 1, y: 0 }
    v = item.turned ? { x: -1, y: 0 } : { x: 0, y: 1 }
    origin = { x: item.x - (u.x * item.width + v.x * spec.depth) / 2, y: item.y - (u.y * item.width + v.y * spec.depth) / 2 }
  } else {
    const wall = walls(room)[item.wall]!
    u = wall.d
    v = wall.n
    origin = { x: wall.a.x + u.x * item.offset, y: wall.a.y + u.y * item.offset }
  }
  const at = (s: number, t: number) => ({ x: origin.x + u.x * s + v.x * t, y: origin.y + u.y * s + v.y * t })
  return {
    item, spec, origin, u, v, width: item.width, depth: spec.depth,
    corners: [at(0, 0), at(item.width, 0), at(item.width, spec.depth), at(0, spec.depth)],
    centre: at(item.width / 2, spec.depth / 2),
  }
}

const levelsMeet = (a: Spec, b: Spec) => a.z < b.z + b.height && b.z < a.z + a.height

/** The front face of each wall standing inside the room. */
const insideWalls = (room: Room) => (wallsInside(room).length ? walls(room).filter((w, i) => w.partition && (i - room.corners.length) % 2 === 0) : [])

/** Why an item cannot go where it is, or null when it fits. */
export function problem(room: Room, market: Market, item: Item, others: Item[]): string | null {
  const f = footprint(room, market, item)
  if (item.wall !== null) {
    const wall = walls(room)[item.wall]
    if (!wall || wall.open) return 'There is no wall here.'
    if (item.offset < 0 || item.offset + item.width > wall.length + 1) return 'It runs past the end of the wall.'
    for (const o of openingsOn(room, item.wall)) {
      if (o.offset + o.width <= item.offset || item.offset + item.width <= o.offset) continue
      if (o.kind !== 'window') return `It blocks a ${o.kind === 'door' ? 'door' : 'doorway'}.`
      if (f.spec.z + f.spec.height > o.sill + 1 && f.spec.z < o.sill + o.height && f.spec.group !== 'Base') return 'It covers a window.'
    }
  }
  if (f.spec.z + f.spec.height > room.height) return 'It is taller than the room.'
  const samples = f.corners.concat(f.corners.map((c, i) => ({ x: (c.x + f.corners[(i + 1) % 4]!.x) / 2, y: (c.y + f.corners[(i + 1) % 4]!.y) / 2 })))
  if (samples.some((p) => !insideOutline(room.corners, p))) return 'It does not fit inside the room.'
  for (const w of insideWalls(room)) if (overlaps(f.corners, slab(w))) return `It runs into ${wallName(w.index, room)}.`
  for (const other of others) {
    if (other.id === item.id) continue
    const g = footprint(room, market, other)
    if (levelsMeet(f.spec, g.spec) && overlaps(f.corners, g.corners)) return `It overlaps the ${g.spec.name.toLowerCase()}.`
  }
  return null
}

/** True when a floor-standing item sits in the space a door needs to open, or in front of a doorway. */
export function blocksDoor(room: Room, market: Market, item: Item) {
  const f = footprint(room, market, item)
  if (f.spec.group === 'Wall') return false
  return walls(room).some((w) => openingsOn(room, w.index).some((o) => {
    if (o.kind === 'window') return false
    const at = (s: number, t: number) => ({ x: w.a.x + w.d.x * s + w.n.x * t, y: w.a.y + w.d.y * s + w.n.y * t })
    const reach = o.kind === 'door' && o.swing !== 'out' ? o.width : 700
    return overlaps(f.corners, [at(o.offset, 0), at(o.offset + o.width, 0), at(o.offset + o.width, reach), at(o.offset, reach)])
  }))
}
const fits = (room: Room, market: Market, item: Item, others: Item[]) => !problem(room, market, item, others) && !blocksDoor(room, market, item)

function make(kind: ItemKind, width: number, wall: number | null, offset: number, items: Item[]): Item {
  return { id: nextId(kind, items.map((i) => i.id)), kind, width, wall, offset, x: 0, y: 0, turned: false }
}

/** Every offset worth trying on a wall: a regular grid plus flush against neighbours, corners and openings. */
function offsets(room: Room, market: Market, wall: Wall, width: number, items: Item[]) {
  const edges = [0, wall.length - width]
  for (const i of items) {
    if (i.wall === wall.index) edges.push(i.offset + i.width, i.offset - width)
    else {
      // Cabinets on the neighbouring wall take up the corner.
      const along = footprint(room, market, i).corners.map((c) => (c.x - wall.a.x) * wall.d.x + (c.y - wall.a.y) * wall.d.y)
      edges.push(Math.ceil(Math.max(...along)), Math.floor(Math.min(...along)) - width)
    }
  }
  for (const w of insideWalls(room)) if (w.partition !== wall.partition) {
    const along = slab(w).map((c) => (c.x - wall.a.x) * wall.d.x + (c.y - wall.a.y) * wall.d.y)
    edges.push(Math.ceil(Math.max(...along)), Math.floor(Math.min(...along)) - width)
  }
  for (const o of openingsOn(room, wall.index)) edges.push(o.offset + o.width, o.offset - width)
  for (let at = 0; at <= wall.length - width; at += 100) edges.push(at)
  return [...new Set(edges.map(Math.round))].filter((e) => e >= 0 && e + width <= wall.length + 1).sort((a, b) => a - b)
}

/** Adds an item in the first place it fits, starting with the preferred wall. Null when there is no space. */
export function addItem(room: Room, market: Market, items: Item[], kind: ItemKind, preferredWall?: number): Item | null {
  const spec = catalogue(market)[kind]
  if (kind === 'island') return addIsland(room, market, items)
  const order = walls(room).filter((w) => !w.open).sort((a, b) => Number(b.index === preferredWall) - Number(a.index === preferredWall))
  if (kind === 'hood') {
    const hob = items.find((i) => i.kind === 'hob' && i.wall !== null)
    if (hob) {
      const width = spec.widths.find((w) => w === hob.width) ?? spec.widths[0]!
      const item = make(kind, width, hob.wall, Math.round(hob.offset + (hob.width - width) / 2), items)
      if (!problem(room, market, item, items)) return item
    }
  }
  const fallback = [...spec.widths].sort((a, b) => b - a).filter((w) => w < spec.widths[0]!)
  for (const width of [spec.widths[0]!, ...fallback]) {
    for (const wall of order) {
      for (const offset of offsets(room, market, wall, width, items)) {
        const item = make(kind, width, wall.index, offset, items)
        if (fits(room, market, item, items)) return item
      }
    }
  }
  return null
}

function addIsland(room: Room, market: Market, items: Item[]): Item | null {
  const spec = catalogue(market).island
  const xs = room.corners.map((c) => c.x)
  const ys = room.corners.map((c) => c.y)
  // The island's middle must clear every wall and floor cabinet by the walkway plus half its depth.
  const solid = walls(room).filter((w) => !w.open).map((w) => [w.a, w.b])
  for (const i of items) if (footprint(room, market, i).spec.z === 0) solid.push(footprint(room, market, i).corners)
  const spots: Point[] = []
  for (let x = 0; x <= Math.max(...xs); x += 100)
    for (let y = 0; y <= Math.max(...ys); y += 100)
      if (solid.every((s) => s.every((p, i) => distanceToSegment({ x, y }, p, s[(i + 1) % s.length]!) >= 1000 + spec.depth / 2 - 1))) spots.push({ x, y })
  let best: { item: Item; score: number } | null = null
  for (const width of [...spec.widths].sort((a, b) => b - a)) {
    for (const turned of [false, true]) {
      for (const { x, y } of spots) {
        const item = { ...make('island', width, null, 0, items), x, y, turned }
        const gap = islandGap(room, market, item, items)
        // Prefer a working aisle of about 1.1 m to the cabinets.
        const score = Math.abs(gap - 1100)
        if (gap < 1000 || (best && score >= best.score) || !fits(room, market, item, items)) continue
        best = { item, score }
      }
    }
    const found = best as { item: Item } | null
    if (found) return found.item
  }
  return null
}

/** Shortest walkway around an island: to walls and to cabinets on the floor. */
export function islandGap(room: Room, market: Market, island: Item, items: Item[]) {
  const f = footprint(room, market, island)
  let gap = Infinity
  for (const wall of walls(room)) if (!wall.open) gap = Math.min(gap, shapeGap(f.corners, [wall.a, wall.b]))
  for (const i of items) {
    if (i.id === island.id) continue
    const g = footprint(room, market, i)
    if (g.spec.z === 0) gap = Math.min(gap, shapeGap(f.corners, g.corners))
  }
  return gap
}
function shapeGap(a: Point[], b: Point[]) {
  const seg = (p: Point, q: Point, r: Point) => {
    const l = (r.x - q.x) ** 2 + (r.y - q.y) ** 2
    const t = l ? Math.max(0, Math.min(1, ((p.x - q.x) * (r.x - q.x) + (p.y - q.y) * (r.y - q.y)) / l)) : 0
    return Math.hypot(p.x - q.x - t * (r.x - q.x), p.y - q.y - t * (r.y - q.y))
  }
  let best = Infinity
  for (const [one, two] of [[a, b], [b, a]] as const)
    for (const p of one) for (let i = 0; i < two.length; i++) best = Math.min(best, seg(p, two[i]!, two[(i + 1) % two.length]!))
  return best
}

/** How close, in room millimetres, something must come to line up. */
const LINE_UP = 40

/** A place along a wall worth lining up with. */
export interface Mark {
  s: number
  middle: boolean
  name: string
  item?: Item
  opening?: boolean
}
/** Edges and middles along one wall face: its ends, cabinets on it, and its doors and windows. */
export function marks(room: Room, market: Market, items: Item[], index: number, except: string): Mark[] {
  const w = walls(room)[index]!
  const name = wallName(hostOf(room, index), room)
  const three = (from: number, to: number, more: Omit<Mark, 's' | 'middle'>): Mark[] => [{ s: from, middle: false, ...more }, { s: to, middle: false, ...more }, { s: (from + to) / 2, middle: true, ...more }]
  return [
    ...items.filter((i) => i.wall === index && i.id !== except).flatMap((i) => three(i.offset, i.offset + i.width, { name: specOf(market, i).name.toLowerCase(), item: i })),
    ...openingsOn(room, index).filter((o) => o.id !== except).flatMap((o) => three(o.offset, o.offset + o.width, { name: OPENING_NAMES[o.kind].toLowerCase(), opening: true })),
    { s: 0, middle: false, name: `left end of ${name}` }, { s: w.length, middle: false, name: `right end of ${name}` }, { s: w.length / 2, middle: true, name: `middle of ${name}` },
  ]
}
/** The nearest offset that lines an edge up with an edge or a middle with a middle, or null when none is close. */
export function lineUpAlong(list: Mark[], width: number, offset: number, ok: (offset: number) => boolean): number | null {
  const spots = list.flatMap((m) => (m.middle ? [m.s - width / 2] : [m.s, m.s - width])).map(Math.round)
  return spots.filter((s) => Math.abs(s - offset) <= LINE_UP).sort((a, b) => Math.abs(a - offset) - Math.abs(b - offset)).find(ok) ?? null
}

export interface LineUp {
  axis: 'x' | 'y'
  at: number
  name: string
  middle: boolean
  /** How far to move to line up exactly. */
  by: number
  from: number
  to: number
}
/** What a freestanding unit lines up with on plan, at most one per direction. */
export function lineUps(room: Room, market: Market, items: Item[], item: Item, within = 1.5): LineUp[] {
  const box = (i: Item) => bounds2(footprint(room, market, i).corners)
  const mine = box(item)
  const others = items.filter((i) => i.id !== item.id).map((i) => footprint(room, market, i)).filter((f) => f.spec.z === 0 && Math.min(Math.abs(f.u.x), Math.abs(f.u.y)) < 0.001)
  return (['x', 'y'] as const).flatMap((axis) => {
    const across = axis === 'x' ? 'y' : 'x'
    const mid = (b: ReturnType<typeof bounds2>) => (b[axis][0] + b[axis][1]) / 2
    const found = others.flatMap((f): LineUp[] => {
      const b = bounds2(f.corners)
      const base = { axis, name: f.spec.name.toLowerCase(), from: Math.min(mine[across][0], b[across][0]), to: Math.max(mine[across][1], b[across][1]) }
      return [
        ...mine[axis].flatMap((m) => b[axis].map((at) => ({ ...base, at, middle: false, by: at - m }))),
        { ...base, at: mid(b), middle: true, by: mid(b) - mid(mine) },
      ]
    }).filter((l) => Math.abs(l.by) <= within)
    return found.sort((a, b) => Math.abs(a.by) - Math.abs(b.by) || (a.to - a.from) - (b.to - b.from)).slice(0, 1)
  })
}
const bounds2 = (pts: Point[]) => ({
  x: [Math.min(...pts.map((p) => p.x)), Math.max(...pts.map((p) => p.x))] as [number, number],
  y: [Math.min(...pts.map((p) => p.y)), Math.max(...pts.map((p) => p.y))] as [number, number],
})

/** Moves an item to a finger position: nearest wall for cabinets, free for islands; snaps to neighbours. */
export function dragItem(room: Room, market: Market, items: Item[], item: Item, to: Point): Item {
  if (item.wall === null) {
    const free = { ...item, x: Math.round(to.x), y: Math.round(to.y) }
    const lines = lineUps(room, market, items, free, LINE_UP)
    const by = (axis: 'x' | 'y') => lines.find((l) => l.axis === axis)?.by
    const grid = (v: number) => Math.round(v / STEP) * STEP
    const [x, y] = [by('x'), by('y')]
    return { ...item, x: x === undefined ? grid(to.x) : Math.round(free.x + x), y: y === undefined ? grid(to.y) : Math.round(free.y + y) }
  }
  const off = (w: Wall) => {
    const along = (to.x - w.a.x) * w.d.x + (to.y - w.a.y) * w.d.y
    const away = (to.x - w.a.x) * w.n.x + (to.y - w.a.y) * w.n.y
    return Math.hypot(Math.max(0, -along, along - w.length), Math.max(0, Math.abs(away) - 300, w.partition ? -away : 0))
  }
  const host = walls(room).filter((w) => !w.open && w.length >= item.width).sort((a, b) => off(a) - off(b) || Number(b.index === item.wall) - Number(a.index === item.wall))[0]
  if (!host) return item
  const raw = (to.x - host.a.x) * host.d.x + (to.y - host.a.y) * host.d.y - item.width / 2
  const clamped = Math.max(0, Math.min(Math.floor(host.length - item.width), raw))
  const others = items.filter((i) => i.id !== item.id)
  const clear = (o: number) => o >= 0 && o + item.width <= host.length + 1 && !problem(room, market, { ...item, wall: host.index, offset: o }, others)
  const lined = lineUpAlong(marks(room, market, others, host.index, item.id), item.width, clamped, clear)
  if (lined !== null) return { ...item, wall: host.index, offset: lined }
  const near = offsets(room, market, host, item.width, others)
    .filter((o) => Math.abs(o - clamped) <= 60)
    .sort((a, b) => Math.abs(a - clamped) - Math.abs(b - clamped))
    .find(clear)
  return { ...item, wall: host.index, offset: near ?? Math.round(clamped / STEP) * STEP }
}

/** Clear floor between the fronts of two units that face each other, or Infinity when they do not. */
function facingGap(a: Footprint, b: Footprint) {
  if (a.item.wall === null || b.item.wall === null || a.v.x * b.v.x + a.v.y * b.v.y > -0.9) return Infinity
  const gap = (b.origin.x - a.origin.x) * a.v.x + (b.origin.y - a.origin.y) * a.v.y - a.depth - b.depth
  const side = b.corners.map((c) => (c.x - a.origin.x) * a.u.x + (c.y - a.origin.y) * a.u.y)
  return gap > 0 && Math.min(...side) < a.width && Math.max(...side) > 0 ? gap : Infinity
}

/** Keeps cabinets where they physically stand when the room around them changes, sliding any that would hang past a wall. */
export function carryItems(items: Item[], before: Room, after: Room): Item[] {
  const dx = (before.origin?.x ?? 0) - (after.origin?.x ?? 0)
  const dy = (before.origin?.y ?? 0) - (after.origin?.y ?? 0)
  return items.map((i) => {
    if (i.wall === null) return dx || dy ? { ...i, x: i.x + dx, y: i.y + dy } : i
    const room = Math.floor(walls(after)[i.wall]!.length - i.width)
    const offset = Math.max(0, Math.min(room, keepPlace(before, after, i.wall, i.offset)))
    return offset === i.offset ? i : { ...i, offset }
  })
}

export type Side = 'left' | 'right' | 'front' | 'back'
export interface Gap {
  side: Side
  /** Clear distance to the nearest wall or unit. */
  size: number
  from: Point
  to: Point
  /** What it is measured to. */
  ref: string
}

/**
 * Clear space around an item. For wall units, left and right are as you face them. For an island they are as
 * seen on the plan before it is turned.
 */
export function gaps(room: Room, market: Market, items: Item[], item: Item): Gap[] {
  const f = footprint(room, market, item)
  const lines: [Point, Point, string][] = outline(room).filter((w) => !w.open && w.index !== item.wall).map((w) => [w.a, w.b, wallName(w.index, room)])
  for (const w of insideWalls(room)) if (item.wall === null || walls(room)[item.wall]!.partition !== w.partition) slab(w).forEach((c, i, all) => lines.push([c, all[(i + 1) % 4]!, wallName(w.index, room)]))
  for (const other of items) {
    if (other.id === item.id) continue
    const g = footprint(room, market, other)
    if (levelsMeet(f.spec, g.spec)) g.corners.forEach((c, i) => lines.push([c, g.corners[(i + 1) % 4]!, g.spec.name]))
  }
  const at = (s: number, t: number) => ({ x: f.origin.x + f.u.x * s + f.v.x * t, y: f.origin.y + f.u.y * s + f.v.y * t })
  const minus = (p: Point) => ({ x: -p.x, y: -p.y })
  const look: [Side, Point, (k: number) => Point][] = [
    ['left', minus(f.u), (k) => at(0, f.depth * k)],
    ['right', f.u, (k) => at(f.width, f.depth * k)],
    ['front', f.v, (k) => at(f.width * k, f.depth)],
  ]
  if (item.wall === null) look.push(['back', minus(f.v), (k) => at(f.width * k, 0)])
  return look.flatMap(([side, dir, start]) => {
    let best: Gap | null = null
    for (const k of [0.5, 0.02, 0.26, 0.74, 0.98]) {
      const from = start(k)
      for (const [a, b, ref] of lines) {
        const size = ray(from, dir, a, b)
        if (size !== null && (!best || size < best.size - 1)) best = { side, size: Math.round(size), from, to: { x: from.x + dir.x * size, y: from.y + dir.y * size }, ref }
      }
    }
    return best ? [best as Gap] : []
  })
}

/** Distance from `p` along unit vector `d` to segment ab, or null when it misses. */
function ray(p: Point, d: Point, a: Point, b: Point): number | null {
  const e = { x: b.x - a.x, y: b.y - a.y }
  const across = d.x * e.y - d.y * e.x
  if (Math.abs(across) < 1e-6 * Math.hypot(e.x, e.y)) return null
  const w = { x: a.x - p.x, y: a.y - p.y }
  const distance = (w.x * e.y - w.y * e.x) / across
  const along = (w.x * d.y - w.y * d.x) / across
  return distance >= -2 && along >= -1e-6 && along <= 1 + 1e-6 ? Math.max(0, distance) : null
}

/** The item moved so that its gap on one side is exactly `size`. */
export function setGap(room: Room, market: Market, items: Item[], item: Item, side: Side, size: number): Item | null {
  const gap = gaps(room, market, items, item).find((g) => g.side === side)
  if (!gap || (item.wall !== null && side === 'front')) return null
  const by = gap.size - size
  if (item.wall !== null) return { ...item, offset: item.offset + (side === 'right' ? by : -by) }
  const { u, v } = footprint(room, market, item)
  const dir = side === 'left' || side === 'right' ? u : v
  const signed = side === 'right' || side === 'front' ? by : -by
  return { ...item, x: Math.round(item.x + dir.x * signed), y: Math.round(item.y + dir.y * signed) }
}

/** A copy of an item in the nearest place it fits, on the same wall first. Null when there is no space. */
export function duplicateItem(room: Room, market: Market, items: Item[], item: Item): Item | null {
  if (item.wall === null) return addItem(room, market, items, item.kind)
  const near = (i: Item) => Math.abs(i.offset - item.offset)
  for (const wall of walls(room).filter((w) => !w.open).sort((a, b) => Number(b.index === item.wall) - Number(a.index === item.wall))) {
    const spot = offsets(room, market, wall, item.width, items).map((o) => ({ ...item, ...make(item.kind, item.width, wall.index, o, items) })).filter((i) => fits(room, market, i, items)).sort((a, b) => near(a) - near(b))[0]
    if (spot) return spot
  }
  return null
}

export interface TapeOut {
  /** Name and length of the wall to line up with. */
  wall: string
  length: number
  units: { label: string; size: string; x: number; y: number; z: number; width: number; height: number; depth: number; turn: number }[]
}

/**
 * The design as boxes for the camera view, in metres from the start of the longest wall: x along it, z into the
 * room, y up, centred on each box. `turn` is radians about the vertical axis, anticlockwise from above.
 */
export function tapeOut(room: Room, market: Market, items: Item[]): TapeOut | null {
  const wall = outline(room).filter((w) => !w.open).sort((a, b) => b.length - a.length)[0]
  if (!wall) return null
  const units = items.map((item) => {
    const f = footprint(room, market, item)
    const p = { x: f.centre.x - wall.a.x, y: f.centre.y - wall.a.y }
    const [ux, uz] = [f.u.x * wall.d.x + f.u.y * wall.d.y, f.u.x * wall.n.x + f.u.y * wall.n.y]
    const mm = (v: number) => formatLength(v, market).replace(' mm', '')
    return {
      label: f.spec.name, size: `${mm(f.width)} × ${mm(f.depth)} × ${mm(f.spec.height)}`,
      x: (p.x * wall.d.x + p.y * wall.d.y) / 1000, y: (f.spec.z + f.spec.height / 2) / 1000, z: (p.x * wall.n.x + p.y * wall.n.y) / 1000,
      width: f.width / 1000, height: f.spec.height / 1000, depth: f.depth / 1000, turn: Math.atan2(-uz, ux),
    }
  })
  return { wall: wallName(wall.index, room), length: wall.length / 1000, units }
}

export interface Check {
  level: 'fix' | 'advice'
  text: string
}

/** Planning advice. "fix" means the design does not physically work. */
export function checks(room: Room, market: Market, items: Item[]): Check[] {
  const out: Check[] = []
  const spec = catalogue(market)
  const len = (mm: number) => formatLength(mm, market)
  for (const item of items) {
    const reason = problem(room, market, item, items)
    if (reason) out.push({ level: 'fix', text: `${spec[item.kind].name}: ${reason}` })
    else if (blocksDoor(room, market, item)) out.push({ level: 'advice', text: `${spec[item.kind].name}: it is in the way of a door or doorway.` })
  }
  const find = (kind: ItemKind) => items.find((i) => i.kind === kind)
  const missing = (['sink', 'hob', 'fridge'] as const).filter((k) => !find(k))
  if (missing.length) out.push({ level: 'advice', text: `Still to add: ${missing.map((k) => spec[k].name.toLowerCase()).join(', ')}.` })
  else {
    const [s, h, f] = (['sink', 'hob', 'fridge'] as const).map((k) => footprint(room, market, find(k)!).centre) as [Point, Point, Point]
    const legs = [[s, h], [h, f], [f, s]].map(([a, b]) => Math.hypot(a!.x - b!.x, a!.y - b!.y))
    const total = legs.reduce((a, b) => a + b, 0)
    if (total > 7900) out.push({ level: 'advice', text: `Sink, hob and fridge are spread out (${len(total)} round trip). Aim for ${len(7900)} or less.` })
    if (Math.min(...legs) < 900) out.push({ level: 'advice', text: 'Two of the sink, hob and fridge are very close together. Leave some worktop between them.' })
  }
  const floor = items.map((i) => footprint(room, market, i)).filter((f) => f.spec.z === 0)
  let tight = Infinity
  floor.forEach((a, i) => {
    if (a.item.kind === 'island') tight = Math.min(tight, islandGap(room, market, a.item, items))
    for (const b of floor.slice(i + 1)) tight = Math.min(tight, facingGap(a, b))
  })
  if (tight < 1000) out.push({ level: 'advice', text: `The narrowest walkway is ${len(tight)}. Aim for at least ${len(1000)}.` })
  const hob = find('hob')
  if (hob && !find('hood')) out.push({ level: 'advice', text: 'Add a hood above the hob to clear steam and smoke.' })
  if (hob?.wall != null && openingsOn(room, hob.wall).some((o) => o.kind === 'window' && o.offset < hob.offset + hob.width && hob.offset < o.offset + o.width))
    out.push({ level: 'advice', text: 'The hob is under a window. Move it if you can: curtains and draughts are a hazard.' })
  return out
}

/**
 * A first layout to react to: sink under the widest window, then the hob and fridge positions that give
 * the best work triangle, then the hood, dishwasher and storage. It is a starting point, not a finished design.
 */
export function suggest(room: Room, market: Market): Item[] {
  const spec = catalogue(market)
  const items: Item[] = []
  const sides = walls(room).filter((w) => !w.open)
  const window = room.openings.filter((o) => o.kind === 'window').sort((a, b) => b.width - a.width)[0]
  const sinkWall = sides.find((w) => w.index === window?.wall) ?? [...sides].sort((a, b) => b.length - a.length)[0]
  if (!sinkWall) return items
  const target = window ? window.offset + window.width / 2 : sinkWall.length / 2
  const places = (kind: ItemKind, width: number, on: Wall[]) =>
    on.flatMap((w) => offsets(room, market, w, width, items).map((o) => make(kind, width, w.index, o, items))).filter((i) => fits(room, market, i, items))
  const nearest = (list: Item[]) => list.sort((a, b) => Math.abs(a.offset + a.width / 2 - target) - Math.abs(b.offset + b.width / 2 - target))[0]
  const sink = spec.sink.widths.map((w) => nearest([sinkWall].flatMap((s) => places('sink', w, [s])))).find(Boolean) ?? places('sink', spec.sink.widths[1]!, sides)[0]
  if (!sink) return items
  items.push(sink)

  const centre = (i: Item) => footprint(room, market, i).centre
  const gap = (a: Item, b: Item) => Math.hypot(centre(a).x - centre(b).x, centre(a).y - centre(b).y)
  const underWindow = (i: Item) => openingsOn(room, i.wall!).some((o) => o.kind === 'window' && o.offset < i.offset + i.width && i.offset < o.offset + o.width)
  /** Distance to the nearest wall end or door: 0 is flush, and under 300 mm is too narrow to use. */
  const spare = (i: Item) => {
    const w = sides.find((s) => s.index === i.wall)!
    const stops = [0, w.length, ...openingsOn(room, i.wall!).filter((o) => o.kind !== 'window').flatMap((o) => [o.offset, o.offset + o.width])]
    return Math.min(...stops.map((s) => Math.min(Math.abs(i.offset - s), Math.abs(i.offset + i.width - s))))
  }
  const hobs = places('hob', spec.hob.widths[0]!, sides)
  const fridges = places('fridge', spec.fridge.widths[0]!, sides)
  // How far short of a 1 m walkway each position falls once the wall it faces has cabinets too.
  const squeeze = new Map<Item, Map<number, number>>()
  for (const i of [sink, ...hobs, ...fridges]) {
    const f = footprint(room, market, i)
    const to = new Map<number, number>()
    for (const w of sides) {
      if (w.index === i.wall || f.v.x * w.n.x + f.v.y * w.n.y > -0.9) continue
      const ahead = (w.a.x - f.origin.x) * f.v.x + (w.a.y - f.origin.y) * f.v.y - f.depth
      const ends = [w.a, w.b].map((p) => (p.x - f.origin.x) * f.u.x + (p.y - f.origin.y) * f.u.y)
      if (ahead > 0 && Math.min(...ends) < f.width && Math.max(...ends) > 0) to.set(w.index, Math.max(0, 1000 + spec.base.depth - ahead))
    }
    squeeze.set(i, to)
  }
  const cramped = (a: Item, b: Item) => 5 * Math.max(squeeze.get(a)?.get(b.wall!) ?? 0, squeeze.get(b)?.get(a.wall!) ?? 0)
  const penalty = (d: number) => (d < 1200 ? (1200 - d) * 3 : d > 2700 ? d - 2700 : 0)
  let best: { hob: Item; fridge: Item; score: number } | null = null
  for (const hob of hobs) {
    const first = penalty(gap(sink, hob)) + (underWindow(hob) ? 3000 : 0) + (spare(hob) < 300 ? 600 : 0) + cramped(sink, hob) + (hob.wall === sink.wall ? 0 : 150)
    if (best && first >= best.score) continue
    for (const fridge of fridges) {
      const score = first + penalty(gap(hob, fridge)) + penalty(gap(fridge, sink)) + (spare(fridge) < 50 ? 0 : 1500) + cramped(hob, fridge) + cramped(fridge, sink)
      if ((best && score >= best.score) || problem(room, market, fridge, [hob])) continue
      best = { hob, fridge, score }
    }
  }
  if (best) items.push(best.hob, best.fridge)
  const push = (item: Item | null | undefined) => item && items.push(item)
  if (best) push(addItem(room, market, items, 'hood', best.hob.wall!))
  for (const width of spec.dishwasher.widths) {
    const beside = places('dishwasher', width, sides.filter((w) => w.index === sink.wall)).filter((i) => Math.abs(i.offset + i.width - sink.offset) < 3 || Math.abs(sink.offset + sink.width - i.offset) < 3)[0]
    if (beside) {
      items.push(beside)
      break
    }
  }
  const used = [...new Set([sink.wall, best?.hob.wall, best?.fridge.wall].filter((w): w is number => w != null))]
  for (const index of used) {
    const wall = sides.find((w) => w.index === index)!
    fill(room, market, items, wall, 'base')
    fill(room, market, items, wall, 'wall')
  }
  // One drawer unit beside the hob is the first thing most cooks reach for.
  const beside = best && items.find((i) => i.kind === 'base' && i.wall === best!.hob.wall && spec.drawers.widths.includes(i.width) && (Math.abs(i.offset + i.width - best!.hob.offset) < 3 || Math.abs(best!.hob.offset + best!.hob.width - i.offset) < 3))
  if (beside) items[items.indexOf(beside)] = { ...beside, kind: 'drawers', id: nextId('drawers', items.map((i) => i.id)) }
  return items
}

/** Puts something in the free place nearest to a spot along one wall. */
export function placeNear(room: Room, market: Market, items: Item[], kind: ItemKind, wall: number, near: number): Item | null {
  const width = catalogue(market)[kind].widths[0]!
  const spots = offsets(room, market, walls(room)[wall]!, width, items).map((o) => make(kind, width, wall, o, items)).filter((i) => fits(room, market, i, items))
  return spots.sort((a, b) => Math.abs(a.offset - near) - Math.abs(b.offset - near))[0] ?? null
}

/** A cabinet at one exact place, or null when something is in the way. */
export function placeAt(room: Room, market: Market, items: Item[], kind: ItemKind, wall: number, offset: number): Item | null {
  const item = make(kind, catalogue(market)[kind].widths[0]!, wall, offset, items)
  return fits(room, market, item, items) ? item : null
}

/** Fills each free stretch of a wall with the standard cabinets that leave the smallest gap. */
export function fill(room: Room, market: Market, items: Item[], wall: Wall, kind: 'base' | 'wall') {
  const widths = [...catalogue(market)[kind].widths].filter((w) => w <= 920).sort((a, b) => b - a)
  const smallest = widths[widths.length - 1]!
  const clear = (item: Item) => fits(room, market, item, items) && (kind === 'wall' || items.every((i) => footprint(room, market, i).spec.z > 0 || facingGap(footprint(room, market, item), footprint(room, market, i)) >= 1000))
  for (let guard = 0; guard < 12; guard++) {
    const start = offsets(room, market, wall, smallest, items).find((o) => clear(make(kind, smallest, wall.index, o, items)))
    if (start === undefined) return
    let length = smallest
    // Coarse steps first, then millimetres, so that sizes in inches fit exactly too.
    for (const step of [10, 1]) while (start + length + step <= wall.length + 1 && clear(make(kind, length + step, wall.index, start, items))) length += step
    let at = start
    for (const width of pack(widths, length)) {
      items.push(make(kind, width, wall.index, at, items))
      at += width
    }
  }
}

/** Widths adding up as close to `length` as possible without passing it, using the fewest cabinets. */
export function pack(widths: number[], length: number): number[] {
  const best: (number[] | undefined)[] = [[]]
  let reach = 0
  for (let sum = 0; sum <= length; sum++) {
    const so = best[sum]
    if (!so) continue
    reach = sum
    for (const w of widths) if (sum + w <= length && (!best[sum + w] || best[sum + w]!.length > so.length + 1)) best[sum + w] = [...so, w]
  }
  return best[reach]!
}

/** Worktop run in mm: base units plus the island, leaving out a freestanding US range. */
export function worktopLength(market: Market, items: Item[]) {
  const spec = catalogue(market)
  return items.reduce((sum, i) => sum + (spec[i.kind].worktop && !(market === 'US' && i.kind === 'hob') ? i.width : 0), 0)
}
