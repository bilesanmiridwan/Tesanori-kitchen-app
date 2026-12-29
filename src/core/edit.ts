import { catalogue, type ItemKind } from './catalog'
import { addItem, dragItem, footprint, gaps, lineUpAlong, marks, problem, setGap, type Item, type Side } from './layout'
import {
  addOpening, addPartition, distanceToSegment, hostOf, insideOutline, joinedTo, MIN_WALL, movePartition, nextId, OPENING_NAMES, OPENING_SIZES, openingsOn, overlaps, partitionProblem,
  setPartitionLength, slab, slideOpening, snapEnd, spanFor, spans, updateOpening, WALL_THICKNESS, wallDistance, wallName, walls, wallsInside, type Opening, type OpeningKind, type Partition, type Point, type Room, type Wall,
} from './room'
import { formatLength, type Market } from './units'
import { seenFace, wallAt, type Lens } from './view'

/** Everything an edit can change. Every view reads and writes this one copy. */
export interface Plan {
  room: Room
  items: Item[]
}
export type Thing =
  | { type: 'item'; item: Item }
  | { type: 'opening'; opening: Opening }
  | { type: 'partition'; partition: Partition; wall: Wall }
  | { type: 'side'; wall: Wall }

const SIDE = 'side-'
export const sideId = (index: number) => `${SIDE}${index}`

export function find({ room, items }: Plan, id: string | null): Thing | null {
  if (!id) return null
  const item = items.find((i) => i.id === id)
  if (item) return { type: 'item', item }
  const opening = room.openings.find((o) => o.id === id)
  if (opening) return { type: 'opening', opening }
  const partition = wallsInside(room).find((p) => p.id === id)
  if (partition) return { type: 'partition', partition, wall: walls(room).find((w) => w.partition === id)! }
  const wall = id.startsWith(SIDE) ? walls(room)[Number(id.slice(SIDE.length))] : undefined
  return wall && !wall.partition && !wall.open ? { type: 'side', wall } : null
}

/** Sizes on this grid read cleanly in each market: 10 mm, or half an inch. */
const grid = (v: number, market: Market) => (market === 'US' ? Math.round(Math.round(v / 12.7) * 12.7) : Math.round(v / 10) * 10)
export const nudgeStep = (market: Market, big = false) => (market === 'US' ? (big ? 152.4 : 12.7) : big ? 100 : 10)

/** A new cabinet, door, window or opening in the first place it fits, to preview. Null when there is none. */
export function start(plan: Plan, market: Market, kind: ItemKind | OpeningKind, near?: number): { plan: Plan; id: string } | null {
  const { room, items } = plan
  if (kind === 'door' || kind === 'window' || kind === 'opening') {
    const order = walls(room).filter((w) => !w.open && hostOf(room, w.index) === w.index).sort((a, b) => Number(b.index === near) - Number(a.index === near) || b.length - a.length)
    for (const w of order) {
      const next = addOpening(room, w.index, kind, OPENING_SIZES[kind])
      if (next) return { plan: { room: next, items }, id: next.openings[next.openings.length - 1]!.id }
    }
    return null
  }
  const item = addItem(room, market, items, kind, near)
  return item && { plan: { room, items: [...items, item] }, id: item.id }
}

/** Why something cannot stay where it is, or null. */
export function whyNot({ room, items }: Plan, market: Market, id: string): string | null {
  const it = find({ room, items }, id)
  if (it?.type === 'item') return problem(room, market, it.item, items)
  if (it?.type === 'opening') return spanFor(room, it.opening) ? null : `It does not fit on ${wallName(it.opening.wall, room)}.`
  if (it?.type === 'partition') {
    const reason = partitionProblem(room, it.partition)
    if (reason) return reason
    const hit = items.find((i) => overlaps(footprint(room, market, i).corners, slab(it.wall)))
    return hit ? `It runs into the ${catalogue(market)[hit.kind].name.toLowerCase()}.` : null
  }
  return null
}

/** Where a drag began, so the thing keeps its place under the finger. */
export interface Grab {
  id: string
  plan: Plan
  /** Height of the spot held, for cabinets. */
  z: number
  hold: Point
  /** Openings: the face it was held on, and how far its left edge was from the finger. */
  wall: number
  along: number
}
export function grab(plan: Plan, market: Market, id: string, lens: Lens, q: Point): Grab | null {
  const it = find(plan, id)
  if (!it || it.type === 'side') return null
  const base = { id, plan, z: 0, hold: { x: 0, y: 0 }, wall: -1, along: 0 }
  if (it.type === 'opening') {
    const w = seenFace(plan.room, lens, it.opening.wall)
    const at = lens.onWall(q, w)
    const o = openingsOn(plan.room, w.index).find((x) => x.id === id)!
    return { ...base, wall: w.index, along: at ? o.offset - at.s : -o.width / 2 }
  }
  if (it.type === 'partition') return { ...base, hold: lens.onFloor(q) }
  const f = footprint(plan.room, market, it.item)
  const z = f.spec.z + f.spec.height / 2
  const p = lens.onFloor(q, z)
  return { ...base, z, hold: { x: f.centre.x - p.x, y: f.centre.y - p.y } }
}
/** Holds a preview by its middle, for a tap that should bring it to the finger. */
export function grabMiddle(plan: Plan, market: Market, id: string, lens: Lens, q: Point): Grab | null {
  const held = grab(plan, market, id, lens, q)
  const it = find(plan, id)
  if (!held || !it) return null
  if (it.type === 'opening') return { ...held, along: -it.opening.width / 2 }
  if (it.type === 'item') return { ...held, hold: { x: 0, y: 0 } }
  return held
}

/**
 * Moves what is held to a point of the picture. Cabinets and islands follow the same plane and snaps as on plan. Doors,
 * windows and openings slide along their wall; only a preview (`free`) may change wall.
 */
export function drag(held: Grab, market: Market, lens: Lens, q: Point, free = false): Plan {
  const { plan, id } = held
  const { room, items } = plan
  const it = find(plan, id)
  if (it?.type === 'item') {
    const p = lens.onFloor(q, held.z)
    const next = dragItem(room, market, items, it.item, { x: p.x + held.hold.x, y: p.y + held.hold.y })
    return { room, items: items.map((i) => (i.id === id ? next : i)) }
  }
  if (it?.type === 'opening') {
    const own = walls(room)[held.wall]!
    const target = free ? (wallAt(room, lens, q) ?? own) : own
    const same = hostOf(room, target.index) === hostOf(room, own.index)
    const at = lens.onWall(q, target)
    // A wall seen edge on gives no position, so use the floor under the finger.
    const p = lens.onFloor(q)
    const s = at?.s ?? (p.x - target.a.x) * target.d.x + (p.y - target.a.y) * target.d.y
    const wanted = s + (same ? held.along : -it.opening.width / 2)
    const lined = lineUpAlong(marks(room, market, items, target.index, id), it.opening.width, wanted, (at) => spans(room, target.index, id).some((x) => at >= x.from - 0.5 && at + it.opening.width <= x.to + 0.5))
    const next = slideOpening(room, id, target.index, lined ?? grid(wanted, market))
    return next ? { room: next, items } : plan
  }
  if (it?.type === 'partition') {
    const p = lens.onFloor(q)
    const next = movePartition(room, id, { x: grid(p.x - held.hold.x, market), y: grid(p.y - held.hold.y, market) })
    return next ? { room: next, items } : plan
  }
  return plan
}

/** Moves something one step the way an arrow key points in this view, along the plane or wall it may use. */
export function nudge(plan: Plan, market: Market, id: string, lens: Lens, key: 'left' | 'right' | 'up' | 'down', step: number): Plan {
  const { room, items } = plan
  const it = find(plan, id)
  const base = key === 'left' || key === 'right' ? lens.right : lens.up
  const sign = key === 'left' || key === 'down' ? -1 : 1
  const way = { x: base.x * sign, y: base.y * sign }
  if (!it || it.type === 'side' || !(way.x || way.y)) return plan
  const host = it.type === 'item' && it.item.wall !== null ? walls(room)[it.item.wall]! : it.type === 'opening' ? walls(room)[it.opening.wall]! : null
  if (host) {
    const lean = way.x * host.d.x + way.y * host.d.y
    if (Math.abs(lean) < 0.2) return plan
    const by = Math.sign(lean) * step
    if (it.type === 'item') {
      const offset = Math.round(Math.max(0, Math.min(Math.floor(host.length - it.item.width), it.item.offset + by)))
      return { room, items: items.map((i) => (i.id === id ? { ...i, offset } : i)) }
    }
    if (it.type === 'opening') {
      const span = spanFor(room, it.opening)
      if (!span) return plan
      const offset = Math.round(Math.max(Math.ceil(span.from), Math.min(Math.floor(span.to - it.opening.width), it.opening.offset + by)))
      return { room: { ...room, openings: room.openings.map((o) => (o.id === id ? { ...o, offset } : o)) }, items }
    }
  }
  // Freestanding things keep to the room's own axes: the one the arrow points along most.
  const by = Math.abs(way.x) >= Math.abs(way.y) ? { x: Math.sign(way.x) * step, y: 0 } : { x: 0, y: Math.sign(way.y) * step }
  if (it.type === 'item') return { room, items: items.map((i) => (i.id === id ? { ...i, x: Math.round(i.x + by.x), y: Math.round(i.y + by.y) } : i)) }
  const next = movePartition(room, id, by)
  return next ? { room: next, items } : plan
}

export interface Dim {
  key: string
  /** What it is measured from. */
  ref: string
  size: number
  /** At the reference, then at the thing. */
  from: Point
  to: Point
  z: number
  editable: boolean
  /** Other things this distance can be measured from, and the one in use. */
  options?: { key: string; name: string }[]
  chosen?: string
  /** True when it runs to the middle of the thing and not to its edge. */
  centre?: boolean
}
/** For each side, what a person chose to measure from, and whether to the middle. */
export type Choices = Record<string, { ref?: string; centre?: boolean }>
const LENGTH = 'length'

/** One side of an opening: the reference, what it is measured to, and the offsets the opening may take. */
function openingSide(plan: Plan, market: Market, w: Wall, id: string, side: 'left' | 'right', choice: Choices[string] = {}) {
  const { room, items } = plan
  const o = openingsOn(room, w.index).find((x) => x.id === id)!
  const span = spans(room, w.index, id).find((s) => o.offset >= s.from - 1 && o.offset + o.width <= s.to + 1)
  if (!span) return null
  const left = side === 'left'
  const centre = !!choice.centre
  const part = centre ? o.width / 2 : left ? 0 : o.width
  const p = o.offset + part
  const list = [{ key: 'end', name: left ? span.start : span.end, s: left ? span.from : span.to }]
  const add = (key: string, name: string, s: number) => { if ((left ? s <= p : s >= p) && !list.some((r) => r.key === key || r.name === name)) list.push({ key, name, s }) }
  const wall = wallName(hostOf(room, w.index), room)
  add('wall', `${left ? 'Left' : 'Right'} end of ${wall}`, left ? 0 : w.length)
  add('middle', `Middle of ${wall}`, w.length / 2)
  const edges = items.filter((i) => i.wall === w.index).flatMap((i) => [i.offset, i.offset + i.width].map((s) => ({ i, s }))).sort((a, b) => Math.abs(a.s - p) - Math.abs(b.s - p))
  for (const { i, s } of edges) add(i.id, catalogue(market)[i.kind].name, s)
  return { o, span, part, p, centre, list: list.slice(0, 6), ref: list.find((r) => r.key === choice.ref) ?? list[0]! }
}

/** Distances that place something, as this view shows them. */
export function dims(plan: Plan, market: Market, id: string, lens: Lens, choices: Choices = {}): Dim[] {
  const { room, items } = plan
  const it = find(plan, id)
  if (it?.type === 'item') {
    const { spec } = footprint(room, market, it.item)
    const z = spec.group === 'Base' || spec.group === 'Island' ? spec.z + spec.height : spec.z + spec.height / 2
    return gaps(room, market, items, it.item)
      .filter((g) => lens.kind !== 'wall' || g.side === 'left' || g.side === 'right')
      .map((g) => ({ key: g.side, ref: g.ref, size: g.size, from: g.to, to: g.from, z, editable: it.item.wall === null || g.side !== 'front' }))
  }
  if (it?.type === 'opening') {
    const w = seenFace(room, lens, it.opening.wall)
    const at = (s: number) => ({ x: w.a.x + w.d.x * s, y: w.a.y + w.d.y * s })
    return (['left', 'right'] as const).flatMap((side) => {
      const m = openingSide(plan, market, w, id, side, choices[side])
      return m ? [{ key: side, ref: m.ref.name, size: Math.round(Math.abs(m.p - m.ref.s)), from: at(m.ref.s), to: at(m.p), z: m.o.sill + m.o.height / 2, editable: true, options: m.list.map(({ key, name }) => ({ key, name })), chosen: m.ref.key, centre: m.centre }] : []
    })
  }
  if (it?.type === 'partition') {
    const { partition: p, wall: w } = it
    const free = !joinedTo(room, p, 'a') || !joinedTo(room, p, 'b')
    const out: Dim[] = [{ key: LENGTH, ref: 'Wall length', size: Math.round(w.length), from: p.a, to: p.b, z: 0, editable: free }]
    for (const g of sideRoom(room, w)) out.push({ ...g, z: 0, editable: true })
    return out
  }
  return []
}

/** Clear floor from the middle of each face of an inside wall to the next wall. */
function sideRoom(room: Room, w: Wall): Pick<Dim, 'key' | 'ref' | 'size' | 'from' | 'to'>[] {
  const faces = walls(room).filter((x) => x.partition === w.partition)
  return faces.flatMap((f, i) => {
    const start = { x: (f.a.x + f.b.x) / 2, y: (f.a.y + f.b.y) / 2 }
    let best: { size: number; ref: string } | null = null
    for (const o of walls(room)) {
      if (o.open || o.partition === w.partition || o.n.x * f.n.x + o.n.y * f.n.y > -0.2) continue
      const size = ((o.a.x - start.x) * o.n.x + (o.a.y - start.y) * o.n.y) / (o.n.x * f.n.x + o.n.y * f.n.y)
      const hit = { x: start.x + f.n.x * size, y: start.y + f.n.y * size }
      if (size >= 0 && distanceToSegment(hit, o.a, o.b) < 1 && (!best || size < best.size)) best = { size, ref: wallName(hostOf(room, o.index), room) }
    }
    return best ? [{ key: i ? 'back' : 'front', ref: best.ref, size: Math.round(best.size), from: { x: start.x + f.n.x * best.size, y: start.y + f.n.y * best.size }, to: start }] : []
  })
}

/** Sets one of those distances exactly. Returns the changed plan, or the reason it cannot be done. */
export function setDim(plan: Plan, market: Market, id: string, lens: Lens, key: string, size: number, choices: Choices = {}): Plan | string {
  const { room, items } = plan
  const it = find(plan, id)
  const len = (mm: number) => formatLength(mm, market)
  if (it?.type === 'item') {
    const next = setGap(room, market, items, it.item, key as Side, size)
    const reason = next ? problem(room, market, next, items) : 'It cannot move that way.'
    return next && !reason ? { room, items: items.map((i) => (i.id === id ? next : i)) } : reason!
  }
  if (it?.type === 'opening') {
    const w = seenFace(room, lens, it.opening.wall)
    const m = openingSide(plan, market, w, id, key === 'left' ? 'left' : 'right', choices[key])
    if (!m) return `It does not fit on ${wallName(it.opening.wall, room)}.`
    const { o, span, part, ref } = m
    const way = key === 'left' ? 1 : -1
    const sizeAt = (offset: number) => (offset + part - ref.s) * way
    const [a, b] = [sizeAt(Math.ceil(span.from)), sizeAt(Math.floor(span.to - o.width))]
    const [least, most] = [Math.max(0, Math.min(a, b)), Math.max(a, b)]
    if (size > most + 0.5 || size < least - 0.5) {
      // Past the far side when it is too much, past the near side when it is too little.
      const stop = (size > most) === (key === 'left') ? span.end : span.start
      const hits = / end of /.test(stop) ? `runs past the ${stop[0]!.toLowerCase()}${stop.slice(1)}` : /^Wall/.test(stop) ? `runs into ${stop}` : `overlaps the ${stop.toLowerCase()}`
      return `Use ${len(Math.ceil(least))} to ${len(Math.floor(most))}. Any ${size > most ? 'more' : 'less'} and the ${OPENING_NAMES[o.kind].toLowerCase()} ${hits}.`
    }
    const next = slideOpening(room, id, w.index, Math.max(span.from, Math.min(span.to - o.width, ref.s + size * way - part)))
    return next ? { room: next, items } : 'It does not fit there.'
  }
  if (it?.type === 'partition') {
    let next: Room | null
    if (key === LENGTH) {
      if (size < MIN_WALL) return `Use ${len(MIN_WALL)} or more.`
      next = setPartitionLength(room, id, size)
    } else {
      const side = sideRoom(room, it.wall).find((s) => s.key === key)
      const n = walls(room).filter((x) => x.partition === id)[key === 'back' ? 1 : 0]!.n
      next = side ? movePartition(room, id, { x: n.x * (side.size - size), y: n.y * (side.size - size) }) : null
    }
    if (!next) return 'The wall does not fit there.'
    return whyNot({ room: next, items }, market, id) ?? { room: next, items }
  }
  return 'It cannot move that way.'
}

/** A wall being drawn. `plan` holds it once it is long enough to stand. */
export interface Drawn {
  plan: Plan
  id: string
  a: Point
  b: Point
  length: number
  /** Walls its two ends join, by name. */
  joins: [string | null, string | null]
  reason: string | null
}
/** `from` and `to` are where the finger went down and is now. Ends within 50 mm of a wall join it. */
export function drawWall(plan: Plan, market: Market, from: Point, to: Point): Drawn {
  const { room, items } = plan
  const id = nextId('partition', wallsInside(room).map((p) => p.id))
  const tidy = (p: Point) => ({ x: grid(p.x, market), y: grid(p.y, market) })
  // Snap from the true spot, so rounding cannot carry an end across the 50 mm line.
  const end = (p: Point, other?: Point) => {
    const snapped = snapEnd(room, p, other)
    return snapped.wall === null ? { ...snapped, point: other ? snapped.point : tidy(snapped.point) } : snapped
  }
  const a = end(from)
  const b = end(to, a.point)
  let length = Math.hypot(b.point.x - a.point.x, b.point.y - a.point.y)
  if (b.wall === null && length > 0) {
    // A free end stops at a round length.
    const k = grid(length, market) / length
    b.point = { x: Math.round(a.point.x + (b.point.x - a.point.x) * k), y: Math.round(a.point.y + (b.point.y - a.point.y) * k) }
    length *= k
  }
  const name = (index: number | null) => (index === null ? null : wallName(index, room))
  const drawn = { id, a: a.point, b: b.point, length: Math.round(length), joins: [name(a.wall), name(b.wall)] as Drawn['joins'] }
  if (length < MIN_WALL) return { ...drawn, plan, reason: 'Draw a longer wall.' }
  const next = { room: addPartition(room, { id, a: a.point, b: b.point, thickness: WALL_THICKNESS }), items }
  return { ...drawn, plan: next, reason: whyNot(next, market, id) }
}

/** Which way a wall runs, in words, against the wall it starts from or else Wall A. */
export function direction(room: Room, p: Partition): string {
  const other = joinedTo(room, p, 'a') ?? walls(room)[0]!
  const long = Math.hypot(p.b.x - p.a.x, p.b.y - p.a.y) || 1
  const lean = Math.abs((p.b.x - p.a.x) * other.d.x + (p.b.y - p.a.y) * other.d.y) / long
  const angle = Math.round((Math.acos(Math.min(1, lean)) * 180) / Math.PI)
  const name = wallName(other.index, room)
  return angle >= 89.5 ? `square to ${name}` : angle < 0.5 ? `parallel to ${name}` : `${angle}° to ${name}`
}

/** Turns a door's hinge side or swing round. Its size, wall and place stay as they are. */
export function flip(room: Room, id: string, what: 'hinge' | 'swing'): Room {
  return { ...room, openings: room.openings.map((o) => (o.id !== id || o.kind !== 'door' ? o : what === 'hinge' ? { ...o, hinge: o.hinge === 'right' ? 'left' : 'right' } : { ...o, swing: o.swing === 'out' ? 'in' : 'out' })) }
}

export const resize = (room: Room, id: string, change: Partial<Pick<Opening, 'width' | 'height' | 'sill' | 'handle'>>) => updateOpening(room, id, change)

/** Takes something away. A wall takes its doors and cabinets with it. */
export function remove({ room, items }: Plan, id: string): Plan {
  const it = find({ room, items }, id)
  if (it?.type === 'item') return { room, items: items.filter((i) => i.id !== id) }
  if (it?.type === 'opening') return { room: { ...room, openings: room.openings.filter((o) => o.id !== id) }, items }
  if (it?.type !== 'partition') return { room, items }
  const first = it.wall.index
  const here = (wall: number | null) => wall === first || wall === first + 1
  const shift = <T extends { wall: number | null }>(x: T): T => (x.wall !== null && x.wall > first ? { ...x, wall: x.wall - 2 } : x)
  return {
    room: { ...room, partitions: wallsInside(room).filter((p) => p.id !== id), openings: room.openings.filter((o) => !here(o.wall)).map(shift) },
    items: items.filter((i) => !here(i.wall)).map(shift),
  }
}

/** Cabinets that worked before a change and do not after it. */
export function upset(before: Plan, after: Plan, market: Market): string | null {
  if (before.room === after.room) return null
  const hit = after.items.find((i) => {
    const was = before.items.find((x) => x.id === i.id)
    return was && !problem(before.room, market, was, before.items) && problem(after.room, market, i, after.items)
  })
  return hit ? `${catalogue(market)[hit.kind].name}: ${problem(after.room, market, hit, after.items)} See Check for what to move.` : null
}

/** What a touch on the plan lands on. `slack` is a fingertip in room millimetres; `wide` is a little more for thin walls. */
export function pickOnPlan({ room, items }: Plan, market: Market, p: Point, slack: number, wide: number, selected?: string | null): string | null {
  const hits = items.filter((i) => insideOutline(footprint(room, market, i).corners, p, slack))
  const near = room.openings.filter((o) => {
    const w = walls(room)[o.wall]!
    const s = (p.x - w.a.x) * w.d.x + (p.y - w.a.y) * w.d.y
    return s >= o.offset - slack && s <= o.offset + o.width + slack && wallDistance(w, p) <= (o.kind === 'window' ? slack : wide)
  })
  const ids = [...hits.map((i) => i.id), ...near.map((o) => o.id)]
  if (selected && ids.includes(selected)) return selected
  // Lower cabinets cover more of the plan than those above them. A cabinet under the finger beats a door beside it.
  const under = items.filter((i) => insideOutline(footprint(room, market, i).corners, p, 0))
  const lower = (list: Item[]) => list.find((i) => i.kind !== 'wall' && i.kind !== 'hood') ?? list[0]
  const found = lower(under)?.id ?? near[0]?.id ?? lower(hits)?.id
  if (found) return found
  const wall = walls(room).filter((w) => !w.open && hostOf(room, w.index) === w.index).map((w) => ({ w, d: wallDistance(w, p) })).sort((a, b) => a.d - b.d)[0]
  return wall && wall.d <= wide ? (wall.w.partition ?? sideId(wall.w.index)) : null
}
