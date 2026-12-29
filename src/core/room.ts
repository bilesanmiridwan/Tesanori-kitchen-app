/** Plan coordinates: x to the right, y down the page, in millimetres. Corners run clockwise on the page. */
export interface Point {
  x: number
  y: number
}
export type OpeningKind = 'door' | 'window' | 'opening'
export type HandleKey = 'lever' | 'knob' | 'pull' | 'bar'
export const HANDLES: Record<HandleKey, string> = { lever: 'Lever handle', knob: 'Round knob', pull: 'Pull handle', bar: 'Long bar' }
export interface Opening {
  id: string
  kind: OpeningKind
  wall: number
  /** Distance from the wall's first corner. */
  offset: number
  width: number
  /** Height of the bottom edge above the floor. */
  sill: number
  height: number
  /** Doors only. The hinge side as you face the wall, and whether it opens towards you. Left and in when absent. */
  hinge?: 'left' | 'right'
  swing?: 'in' | 'out'
  /** Doors only. A lever when absent. */
  handle?: HandleKey
}
/** A wall standing inside the room. `a` to `b` is its centre line; both faces can carry cabinets. */
export interface Partition {
  id: string
  a: Point
  b: Point
  thickness: number
}
/** Something the scan found in the present kitchen. Reference only; it never blocks the new design. */
export interface Existing {
  kind: string
  x: number
  y: number
  width: number
  depth: number
  /** Degrees, clockwise on the page. */
  angle: number
}
export interface Room {
  corners: Point[]
  /** Wall indexes with nothing built there: the side of an open-plan room. */
  openSides: number[]
  height: number
  openings: Opening[]
  existing: Existing[]
  source: 'scan' | 'measured' | 'sample'
  /** How far the plan's top-left corner has moved since the room was made, so freestanding items stay put. */
  origin?: Point
  /** Walls drawn inside the outline. */
  partitions?: Partition[]
  /** Thickness of each outline wall where it is not the usual one. It grows outwards, so the room keeps its size. */
  thickness?: Record<number, number>
}
/** One face of a wall, seen from the side it can be used from. */
export interface Wall {
  index: number
  a: Point
  b: Point
  length: number
  /** Unit vector along the wall. */
  d: Point
  /** Unit vector into the room. */
  n: Point
  open: boolean
  thickness: number
  /** Set for the two faces of a wall inside the room. */
  partition?: string
}

export const MIN_WALL = 100
export const WALL_THICKNESS = 100
/** A new wall's end joins an existing wall when it comes this close, in real millimetres at any zoom. */
export const SNAP = 50
export const DEFAULT_HEIGHT = 2700

type Sides = Pick<Room, 'corners' | 'openSides' | 'partitions' | 'thickness'>

/** Outline walls take the first letters, then the walls inside the room, one letter for both faces. */
export function wallName(index: number, room: Pick<Room, 'corners'>) {
  const n = room.corners.length
  if (index < n) return `Wall ${String.fromCharCode(65 + index)}`
  return `Wall ${String.fromCharCode(65 + n + Math.floor((index - n) / 2))}${(index - n) % 2 ? ', other side' : ''}`
}

const wallCache = new WeakMap<Sides, Wall[]>()

/** Every wall face: the outline in order, then the front and back of each wall inside the room. Rooms are never changed in place, so each is worked out once. */
export function walls(room: Sides): Wall[] {
  let found = wallCache.get(room)
  if (!found) wallCache.set(room, (found = buildWalls(room)))
  return found
}

function buildWalls(room: Sides): Wall[] {
  const face = (index: number, a: Point, b: Point, open: boolean, thickness: number, partition?: string): Wall => {
    const length = Math.hypot(b.x - a.x, b.y - a.y)
    const d = { x: (b.x - a.x) / length, y: (b.y - a.y) / length }
    return { index, a, b, length, d, n: { x: -d.y, y: d.x }, open, thickness, partition }
  }
  const n = room.corners.length
  const out = room.corners.map((a, i) => face(i, a, room.corners[(i + 1) % n]!, room.openSides.includes(i), room.thickness?.[i] ?? WALL_THICKNESS))
  for (const p of room.partitions ?? []) {
    const { n: side } = face(0, p.a, p.b, false, 0)
    const off = (q: Point, k: number) => ({ x: q.x + (side.x * k * p.thickness) / 2, y: q.y + (side.y * k * p.thickness) / 2 })
    out.push(face(out.length, off(p.a, 1), off(p.b, 1), false, p.thickness, p.id))
    out.push(face(out.length, off(p.b, -1), off(p.a, -1), false, p.thickness, p.id))
  }
  return out
}

/** The walls around the room, without those inside it. */
export const outline = (room: Room) => walls(room).slice(0, room.corners.length)

/** Doors and windows belong to the front face of a wall. This is that face for either side. */
export const hostOf = (room: Pick<Room, 'corners'>, index: number) => (index >= room.corners.length && (index - room.corners.length) % 2 ? index - 1 : index)
/** The other face of a wall inside the room, or the same index for an outline wall. */
export const backOf = (room: Pick<Room, 'corners'>, index: number) => (index < room.corners.length ? index : hostOf(room, index) === index ? index + 1 : index - 1)

/** An opening as it appears from the other face of its wall. */
export const mirrored = (o: Opening, length: number, wall: number): Opening => ({
  ...o, wall, offset: length - o.offset - o.width,
  ...(o.kind === 'door' ? { hinge: o.hinge === 'right' ? 'left' as const : 'right' as const, swing: o.swing === 'out' ? 'in' as const : 'out' as const } : null),
})
/** The openings of a wall as seen from one face. */
export function openingsOn(room: Room, index: number): Opening[] {
  const host = hostOf(room, index)
  const own = room.openings.filter((o) => o.wall === host)
  return host === index ? own : own.map((o) => mirrored(o, walls(room)[index]!.length, index))
}

/** A wall's own footprint on plan. For walls inside the room, `trim` shortens both ends. */
export function slab(w: Wall, trim = 0): Point[] {
  const at = (s: number, t: number) => ({ x: w.a.x + w.d.x * s + w.n.x * t, y: w.a.y + w.d.y * s + w.n.y * t })
  return [at(trim, -w.thickness), at(w.length - trim, -w.thickness), at(w.length - trim, 0), at(trim, 0)]
}
/** How far a point on plan is from a wall's nearest surface. 0 inside it. */
export function wallDistance(w: Wall, p: Point) {
  const s = (p.x - w.a.x) * w.d.x + (p.y - w.a.y) * w.d.y
  const t = (p.x - w.a.x) * w.n.x + (p.y - w.a.y) * w.n.y
  return Math.hypot(Math.max(0, -s, s - w.length), Math.max(0, t, -w.thickness - t))
}
const fronts = (room: Room) => walls(room).filter((w) => !w.open && hostOf(room, w.index) === w.index)
/** The line a wall's joins sit on: the inner face of the outline, or the centre of a wall inside the room. */
const joinLine = (w: Wall): [Point, Point] => {
  const k = w.partition ? w.thickness / 2 : 0
  const back = (p: Point) => ({ x: p.x - w.n.x * k, y: p.y - w.n.y * k })
  return [back(w.a), back(w.b)]
}
/** The wall that one end of an inside wall is joined to, or null when that end stands free. */
export function joinedTo(room: Room, p: Partition, end: 'a' | 'b'): Wall | null {
  return fronts(room).find((w) => w.partition !== p.id && distanceToSegment(p[end], ...joinLine(w)) <= 2) ?? null
}
/** Signed distance from `p` along `d` to the endless line through a and b, or null when they are nearly parallel. */
function toLine(p: Point, d: Point, [a, b]: [Point, Point]): number | null {
  const e = { x: b.x - a.x, y: b.y - a.y }
  const across = d.x * e.y - d.y * e.x
  return Math.abs(across) < 0.2 * Math.hypot(e.x, e.y) ? null : ((a.x - p.x) * e.y - (a.y - p.y) * e.x) / across
}
const whole = (p: Point) => ({ x: Math.round(p.x), y: Math.round(p.y) })

export interface Snapped {
  point: Point
  /** The wall it joins, or null when it stands free. */
  wall: number | null
}
/**
 * Where the end of a new wall lands. Within `SNAP` of a wall it joins that wall. `from` is the other end: a wall
 * drawn nearly square to the room is straightened, and then meets the wall it is heading for.
 */
export function snapEnd(room: Room, to: Point, from?: Point, except?: string): Snapped {
  let p = to
  let axis: Point | null = null
  if (from) {
    const run = { x: to.x - from.x, y: to.y - from.y }
    const length = Math.hypot(run.x, run.y)
    for (const w of outline(room)) for (const d of [w.d, w.n]) {
      const along = run.x * d.x + run.y * d.y
      if (length > 1 && Math.abs(along) / length > Math.cos((8 * Math.PI) / 180)) {
        axis = d
        p = { x: from.x + d.x * along, y: from.y + d.y * along }
      }
    }
  }
  const near = (q: Point) => fronts(room).filter((w) => w.partition !== except || !except).map((w) => ({ w, off: wallDistance(w, q) })).filter((x) => x.off <= SNAP).sort((x, y) => x.off - y.off)
  // Straightening must never pull an end away from a wall the person has reached.
  let close = near(p)
  if (!close.length) {
    close = near(to)
    if (close.length) p = to
  }
  if (!close.length) return { point: whole(p), wall: null }
  if (axis) for (const { w } of close) {
    const by = toLine(p, axis, joinLine(w))
    if (by === null) continue
    const point = { x: p.x + axis.x * by, y: p.y + axis.y * by }
    if (distanceToSegment(point, ...joinLine(w)) <= 1) return { point: whole(point), wall: w.index }
  }
  const { w } = close[0]!
  const [a, b] = joinLine(w)
  const corner = [a, b].find((c) => Math.hypot(c.x - p.x, c.y - p.y) <= SNAP)
  const s = Math.max(0, Math.min(w.length, (p.x - a.x) * w.d.x + (p.y - a.y) * w.d.y))
  return { point: whole(corner ?? { x: a.x + w.d.x * s, y: a.y + w.d.y * s }), wall: w.index }
}

/** Why a wall inside the room cannot stand where it is, or null. */
export function partitionProblem(room: Room, p: Partition): string | null {
  const length = Math.hypot(p.b.x - p.a.x, p.b.y - p.a.y)
  if (length < MIN_WALL) return 'Draw a longer wall.'
  for (let k = 0; k <= 1; k += 0.05) if (!insideOutline(room.corners, { x: p.a.x + (p.b.x - p.a.x) * k, y: p.a.y + (p.b.y - p.a.y) * k })) return 'It goes outside the room.'
  const mine = walls(room).find((w) => w.partition === p.id)!
  const ends = { a: joinedTo(room, p, 'a'), b: joinedTo(room, p, 'b') }
  for (const w of fronts(room)) {
    if (w.partition === p.id) continue
    if (!w.partition) {
      if ([p.a, p.b].every((e) => distanceToSegment(e, w.a, w.b) < p.thickness / 2)) return `${wallName(w.index, room)} is already there.`
      continue
    }
    const reach = (w.thickness + p.thickness) / 2 + 1
    const [s0, s1] = [ends.a?.partition === w.partition ? reach : 0, length - (ends.b?.partition === w.partition ? reach : 0)]
    // The other wall may be the one that ends here.
    const other = room.partitions!.find((x) => x.id === w.partition)!
    const meets = (['a', 'b'] as const).some((end) => joinedTo(room, other, end)?.partition === p.id)
    if (meets || s1 <= s0) continue
    const at = (s: number, t: number) => ({ x: mine.a.x + mine.d.x * s + mine.n.x * t, y: mine.a.y + mine.d.y * s + mine.n.y * t })
    if (overlaps([at(s0, -p.thickness), at(s1, -p.thickness), at(s1, 0), at(s0, 0)], slab(w))) return `It crosses ${wallName(w.index, room)}.`
  }
  for (const end of ['a', 'b'] as const) {
    const w = ends[end]
    const cut = w && joinSpan(w, p, end)
    const hole = cut && room.openings.find((o) => o.wall === w.index && o.offset < cut[1] && cut[0] < o.offset + o.width)
    if (hole) return `It would end in the middle of a ${OPENING_NAMES[hole.kind].toLowerCase()}.`
  }
  if (room.openings.some((o) => o.wall === mine.index && !spanFor(room, o))) return 'A door or window in it would no longer fit.'
  return null
}
/** The stretch of a wall covered by another wall that ends on it. */
function joinSpan(w: Wall, p: Partition, end: 'a' | 'b'): [number, number] {
  const length = Math.hypot(p.b.x - p.a.x, p.b.y - p.a.y)
  const across = Math.abs(((p.b.x - p.a.x) * w.d.y - (p.b.y - p.a.y) * w.d.x) / length)
  const half = p.thickness / 2 / Math.max(0.3, across)
  const s = (p[end].x - w.a.x) * w.d.x + (p[end].y - w.a.y) * w.d.y
  return [s - half, s + half]
}

/** Overlap of two convex shapes by separating axes, ignoring contact under 2 mm. */
export function overlaps(a: Point[], b: Point[]) {
  for (const shape of [a, b]) {
    for (let i = 0; i < shape.length; i++) {
      const p = shape[i]!
      const q = shape[(i + 1) % shape.length]!
      const length = Math.hypot(q.x - p.x, q.y - p.y)
      const axis = { x: -(q.y - p.y) / length, y: (q.x - p.x) / length }
      const span = (points: Point[]) => {
        const values = points.map((c) => c.x * axis.x + c.y * axis.y)
        return [Math.min(...values), Math.max(...values)] as const
      }
      const [a0, a1] = span(a)
      const [b0, b1] = span(b)
      if (Math.min(a1, b1) - Math.max(a0, b0) < 2) return false
    }
  }
  return true
}

/** Puts walls inside the room back on the walls they are joined to, after those have moved. */
function follow(before: Room, after: Room, moved?: string): Room {
  const dx = (before.origin?.x ?? 0) - (after.origin?.x ?? 0)
  const dy = (before.origin?.y ?? 0) - (after.origin?.y ?? 0)
  let next = after
  // Twice, so a wall joined to another inside wall follows it too.
  for (let pass = 0; pass < 2; pass++) {
    const partitions = (next.partitions ?? []).map((p, i) => {
      const old = before.partitions!.find((x) => x.id === p.id)!
      const base = pass || p.id === moved ? p : { ...p, a: { x: old.a.x + dx, y: old.a.y + dy }, b: { x: old.b.x + dx, y: old.b.y + dy } }
      const length = Math.hypot(base.b.x - base.a.x, base.b.y - base.a.y)
      const d = { x: (base.b.x - base.a.x) / length, y: (base.b.y - base.a.y) / length }
      const end = (key: 'a' | 'b') => {
        const host = joinedTo(before, old, key)
        const line = host && walls(next)[host.index]
        const by = line && toLine(base[key], d, joinLine(line))
        return by == null ? base[key] : whole({ x: base[key].x + d.x * by, y: base[key].y + d.y * by })
      }
      return { ...next.partitions![i]!, a: end('a'), b: end('b') }
    })
    next = { ...next, partitions }
  }
  return next
}
/** Walls that were joined must still touch, and every inside wall must still work. */
const stillStands = (before: Room, after: Room) => (after.partitions ?? []).every((p) => {
  const old = before.partitions!.find((x) => x.id === p.id)!
  return !partitionProblem(after, p) && (['a', 'b'] as const).every((end) => !joinedTo(before, old, end) || joinedTo(after, p, end))
})

export const wallsInside = (room: Room) => room.partitions ?? []
/** Adds a drawn wall. Check `partitionProblem` before keeping it. */
export const addPartition = (room: Room, p: Partition): Room => ({ ...room, partitions: [...wallsInside(room).filter((x) => x.id !== p.id), p] })

/** Moves a wall inside the room with its doors. Joined ends slide along the walls they meet. Null when it cannot go there. */
export function movePartition(room: Room, id: string, by: Point): Room | null {
  const shift = (p: Point) => ({ x: Math.round(p.x + by.x), y: Math.round(p.y + by.y) })
  const start = { ...room, partitions: wallsInside(room).map((p) => (p.id === id ? { ...p, a: shift(p.a), b: shift(p.b) } : p)) }
  return settle(room, follow(room, start, id), id)
}
/** Keeps doors in other walls where they are, then checks the result. */
function settle(before: Room, after: Room, moved?: string): Room | null {
  const next = { ...after, openings: after.openings.map((o) => {
    const p = walls(before)[o.wall]!.partition
    return p && p !== moved ? { ...o, offset: keepPlace(before, after, o.wall, o.offset) } : o
  }) }
  return stillStands(before, next) ? next : null
}
/** Sets the length of an inside wall by moving an end that stands free. Null when both are joined or it does not fit. */
export function setPartitionLength(room: Room, id: string, length: number): Room | null {
  const p = wallsInside(room).find((x) => x.id === id)
  const end = p && (!joinedTo(room, p, 'b') ? 'b' : !joinedTo(room, p, 'a') ? 'a' : null)
  if (!p || !end) return null
  const from = p[end === 'b' ? 'a' : 'b']
  const now = Math.hypot(p.b.x - p.a.x, p.b.y - p.a.y)
  const to = whole({ x: from.x + ((p[end].x - from.x) * length) / now, y: from.y + ((p[end].y - from.y) * length) / now })
  const next = { ...room, partitions: wallsInside(room).map((x) => (x.id === id ? { ...x, [end]: to } : x)) }
  return length < MIN_WALL ? null : settle(room, next)
}
export const MIN_THICKNESS = 50
export const MAX_THICKNESS = 500
/** Sets how thick a wall is. Null when doors, cabinets' walls or other walls would no longer work. */
export function setThickness(room: Room, index: number, thickness: number): Room | null {
  const w = walls(room)[index]
  if (!w || thickness < MIN_THICKNESS || thickness > MAX_THICKNESS) return null
  if (!w.partition) return { ...room, thickness: { ...room.thickness, [index]: thickness } }
  const next = { ...room, partitions: wallsInside(room).map((p) => (p.id === w.partition ? { ...p, thickness } : p)) }
  return stillStands(room, next) && room.openings.every((o) => spanFor(next, o)) ? next : null
}

export function bounds(points: Point[]) {
  const xs = points.map((p) => p.x)
  const ys = points.map((p) => p.y)
  const minX = Math.min(...xs)
  const minY = Math.min(...ys)
  return { minX, minY, width: Math.max(...xs) - minX, depth: Math.max(...ys) - minY }
}

export function signedArea(points: Point[]) {
  return points.reduce((sum, p, i) => {
    const q = points[(i + 1) % points.length]!
    return sum + p.x * q.y - q.x * p.y
  }, 0) / 2
}

export type Shape = 'rectangle' | 'l' | 'u'

export function shapeRoom(shape: Shape, width: number, depth: number, height = DEFAULT_HEIGHT): Room {
  const cx = Math.round(width * 0.55)
  const cy = Math.round(depth * 0.55)
  const third = Math.round(width / 3)
  const corners: Record<Shape, Point[]> = {
    rectangle: [[0, 0], [width, 0], [width, depth], [0, depth]].map(toPoint),
    l: [[0, 0], [width, 0], [width, cy], [cx, cy], [cx, depth], [0, depth]].map(toPoint),
    u: [[0, 0], [width, 0], [width, depth], [width - third, depth], [width - third, cy], [third, cy], [third, depth], [0, depth]].map(toPoint),
  }
  return { corners: corners[shape], openSides: [], height, openings: [], existing: [], source: 'measured' }
}
const toPoint = ([x, y]: number[]): Point => ({ x: x!, y: y! })

/**
 * Sets one wall's length by moving everything beyond its far corner, so square rooms stay square.
 * Openings keep their distance from the wall's first corner. Returns null if the room would break.
 */
export function setWallLength(room: Room, index: number, length: number): Room | null {
  const wall = walls(room)[index]
  if (!wall || length < MIN_WALL) return null
  const delta = length - wall.length
  const along = (p: Point) => p.x * wall.d.x + p.y * wall.d.y
  const limit = along(wall.b) - 1
  const moved = room.corners.map((p) =>
    along(p) >= limit ? { x: Math.round(p.x + wall.d.x * delta), y: Math.round(p.y + wall.d.y * delta) } : p,
  )
  const next = { ...room, corners: normalise(moved) }
  if (!isValidOutline(next.corners)) return null
  const lengths = walls(next)
  if (next.openings.some((o) => !lengths[o.wall]!.partition && o.offset + o.width > lengths[o.wall]!.length + 1)) return null
  const done = shifted(next, room, bounds(moved))
  return room.partitions?.length ? settle(room, follow(room, done)) : done
}

function shifted(next: Room, room: Room, shift: { minX: number; minY: number }): Room {
  const origin = { x: (room.origin?.x ?? 0) + shift.minX, y: (room.origin?.y ?? 0) + shift.minY }
  return { ...next, origin, existing: room.existing.map((e) => ({ ...e, x: e.x - shift.minX, y: e.y - shift.minY })) }
}

/**
 * Pushes a wall out (positive) or in, sliding its ends along the walls it meets. Doors and windows stay
 * where they physically are. `step` rounds the length of the wall leading to it. Null when it cannot move that far.
 */
export function moveWall(room: Room, index: number, out: number, step = 1): Room | null {
  const sides = outline(room)
  const count = sides.length
  const wall = sides[index]
  if (!wall) return null
  const before = sides[(index + count - 1) % count]!
  const after = sides[(index + 1) % count]!
  const [lead, trail] = [before, after].map((w) => w.d.x * wall.n.x + w.d.y * wall.n.y) as [number, number]
  if (Math.abs(lead) < 0.2 || Math.abs(trail) < 0.2) return null
  const slide = Math.round((before.length - out / lead) / step) * step - before.length
  const push = slide * lead
  const moved = room.corners.map((p, i) => {
    if (i === index) return { x: p.x + before.d.x * slide, y: p.y + before.d.y * slide }
    if (i === (index + 1) % count) return { x: p.x + (after.d.x * push) / trail, y: p.y + (after.d.y * push) / trail }
    return p
  })
  const corners = normalise(moved)
  if (!isValidOutline(corners)) return null
  const pushed = shifted({ ...room, corners }, room, bounds(moved))
  const next = room.partitions?.length ? follow(room, pushed) : pushed
  const openings = room.openings.map((o) => ({ ...o, offset: keepPlace(room, next, o.wall, o.offset) }))
  const lengths = walls(next)
  if (openings.some((o) => o.offset < -1 || o.offset + o.width > lengths[o.wall]!.length + 1)) return null
  const done = { ...next, openings: openings.map((o) => ({ ...o, offset: Math.max(0, o.offset) })) }
  return stillStands(room, done) ? done : null
}

/** The offset on the same wall of a changed room that leaves something in the same real place. */
export function keepPlace(before: Room, after: Room, index: number, offset: number) {
  const from = walls(before)[index]!
  const to = walls(after)[index]!
  const x = from.a.x + from.d.x * offset + (before.origin?.x ?? 0) - (after.origin?.x ?? 0)
  const y = from.a.y + from.d.y * offset + (before.origin?.y ?? 0) - (after.origin?.y ?? 0)
  return Math.round((x - to.a.x) * to.d.x + (y - to.a.y) * to.d.y)
}

/** Floor and wall area in square millimetres. Walls exclude open sides, doors and windows. */
export function areas(room: Room) {
  const built = walls(room).filter((w) => !w.open).reduce((sum, w) => sum + w.length * room.height, 0)
  return { floor: signedArea(room.corners), wall: built - room.openings.reduce((sum, o) => sum + o.width * o.height * (o.wall < room.corners.length ? 1 : 2), 0) }
}

export function normalise(points: Point[]) {
  const { minX, minY } = bounds(points)
  return points.map((p) => ({ x: Math.round(p.x - minX), y: Math.round(p.y - minY) }))
}

export function isValidOutline(points: Point[]) {
  if (points.length < 3 || signedArea(points) < 500_000) return false
  const n = points.length
  for (let i = 0; i < n; i++) {
    const a = points[i]!
    const b = points[(i + 1) % n]!
    if (Math.hypot(b.x - a.x, b.y - a.y) < MIN_WALL) return false
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue
      if (segmentsMeet(a, b, points[j]!, points[(j + 1) % n]!)) return false
    }
  }
  return true
}

const cross = (o: Point, p: Point, q: Point) => (p.x - o.x) * (q.y - o.y) - (p.y - o.y) * (q.x - o.x)
const within = (a: Point, b: Point, p: Point) =>
  p.x >= Math.min(a.x, b.x) && p.x <= Math.max(a.x, b.x) && p.y >= Math.min(a.y, b.y) && p.y <= Math.max(a.y, b.y)

function segmentsMeet(a: Point, b: Point, c: Point, d: Point) {
  const [s1, s2, s3, s4] = [cross(a, b, c), cross(a, b, d), cross(c, d, a), cross(c, d, b)]
  if (((s1 > 0 && s2 < 0) || (s1 < 0 && s2 > 0)) && ((s3 > 0 && s4 < 0) || (s3 < 0 && s4 > 0))) return true
  return (s1 === 0 && within(a, b, c)) || (s2 === 0 && within(a, b, d)) || (s3 === 0 && within(c, d, a)) || (s4 === 0 && within(c, d, b))
}

/** True when the point is inside the outline or within `slack` mm of it. */
export function insideOutline(points: Point[], p: Point, slack = 2) {
  let inside = false
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[i]!
    const b = points[j]!
    if (distanceToSegment(p, a, b) <= slack) return true
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside
  }
  return inside
}

export function distanceToSegment(p: Point, a: Point, b: Point) {
  const lengthSquared = (b.x - a.x) ** 2 + (b.y - a.y) ** 2
  const t = lengthSquared ? Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / lengthSquared)) : 0
  return Math.hypot(p.x - a.x - t * (b.x - a.x), p.y - a.y - t * (b.y - a.y))
}

export const OPENING_NAMES: Record<OpeningKind, string> = { door: 'Door', window: 'Window', opening: 'Opening' }
export const OPENING_SIZES: Record<OpeningKind, { width: number; height: number; sill: number }> = {
  door: { width: 900, height: 2100, sill: 0 },
  window: { width: 1200, height: 1100, sill: 1050 },
  opening: { width: 1200, height: 2100, sill: 0 },
}

/** A free stretch of wall between two things an opening must stay clear of. */
export interface Span {
  from: number
  to: number
  /** What stands at each end, for people: "Left end of Wall A", "Door", "Wall E". */
  start: string
  end: string
}
/** Free stretches of one face, leaving out one opening. */
export function spans(room: Room, index: number, except?: string): Span[] {
  const w = walls(room)[index]!
  if (w.open) return []
  const name = wallName(hostOf(room, index), room)
  const host = walls(room)[hostOf(room, index)]!
  const flip = ([a, b]: [number, number]): [number, number] => (host.index === index ? [a, b] : [w.length - b, w.length - a])
  const stops = openingsOn(room, index).filter((o) => o.id !== except).map((o) => ({ at: [o.offset, o.offset + o.width] as [number, number], name: OPENING_NAMES[o.kind] }))
  for (const p of wallsInside(room)) for (const end of ['a', 'b'] as const)
    if (p.id !== w.partition && joinedTo(room, p, end)?.index === host.index) stops.push({ at: flip(joinSpan(host, p, end)), name: wallName(walls(room).find((x) => x.partition === p.id)!.index, room) })
  const out: Span[] = []
  let from = 0
  let start = `Left end of ${name}`
  for (const s of [...stops.sort((a, b) => a.at[0] - b.at[0]), { at: [w.length, w.length] as [number, number], name: `Right end of ${name}` }]) {
    if (s.at[0] > from) out.push({ from, to: Math.min(w.length, s.at[0]), start, end: s.name })
    if (s.at[1] > from) [from, start] = [s.at[1], s.name]
  }
  return out
}
/** The free stretch an opening stands in, or undefined when it does not fit where it is. */
export function spanFor(room: Room, o: Opening): Span | undefined {
  if (o.width < 300 || o.height < 300 || o.sill < 0 || o.sill + o.height > room.height) return undefined
  return spans(room, o.wall, o.id).find((s) => o.offset >= s.from - 0.5 && o.offset + o.width <= s.to + 1)
}

/** Adds an opening in the middle of the longest free stretch of a wall, or returns null when none fits. */
export function addOpening(room: Room, wallIndex: number, kind: OpeningKind, size: { width: number; height: number; sill: number }): Room | null {
  if (!walls(room)[wallIndex]) return null
  const best = spans(room, wallIndex).reduce<Span | null>((a, b) => (a && a.to - a.from >= b.to - b.from ? a : b), null)
  if (!best || best.to - best.from < size.width || size.sill + size.height > room.height) return null
  const id = nextId(kind, room.openings.map((o) => o.id))
  const offset = Math.round(best.from + (best.to - best.from - size.width) / 2)
  return { ...room, openings: [...room.openings, { id, kind, wall: wallIndex, offset, ...size }] }
}

/** Slides an opening along a wall to the nearest place it fits. Null when that wall has no space for it. */
export function slideOpening(room: Room, id: string, wallIndex: number, offset: number): Room | null {
  const o = room.openings.find((x) => x.id === id)
  if (!o || !walls(room)[wallIndex]) return null
  const host = hostOf(room, wallIndex)
  const wanted = host === wallIndex ? offset : walls(room)[host]!.length - offset - o.width
  const spots = spans(room, host, id).filter((s) => s.to - s.from >= o.width).map((s) => Math.max(Math.ceil(s.from), Math.min(Math.floor(s.to - o.width), wanted)))
  if (!spots.length) return null
  const best = spots.reduce((a, b) => (Math.abs(b - wanted) < Math.abs(a - wanted) ? b : a))
  return { ...room, openings: room.openings.map((x) => (x.id === id ? { ...x, wall: host, offset: Math.round(best) } : x)) }
}

/** Changes one opening, refusing anything that leaves its wall or overlaps a neighbour. */
export function updateOpening(room: Room, id: string, change: Partial<Omit<Opening, 'id' | 'wall' | 'kind'>>): Room | null {
  const current = room.openings.find((o) => o.id === id)
  if (!current) return null
  const next = { ...current, ...change }
  return spanFor(room, next) ? { ...room, openings: room.openings.map((o) => (o.id === id ? next : o)) } : null
}

const DOOR_LINING = 35
/**
 * Where a door leaf hangs, for the plan's arc and the 3D door alike. `w` is the face the opening was read from.
 * `at(degrees)` is the leaf's free end when it is open that far.
 */
export function doorLeaf(w: Wall, o: Opening) {
  const right = o.hinge === 'right'
  const out = o.swing === 'out'
  const length = o.width - DOOR_LINING * 2
  const s = right ? o.offset + o.width - DOOR_LINING : o.offset + DOOR_LINING
  const t = out ? -w.thickness - 16 : 16
  const hinge = { x: w.a.x + w.d.x * s + w.n.x * t, y: w.a.y + w.d.y * s + w.n.y * t }
  const direction = (degrees: number) => {
    const a = (degrees * Math.PI) / 180
    const [k, j] = [Math.cos(a) * (right ? -1 : 1), Math.sin(a) * (out ? -1 : 1)]
    return { x: w.d.x * k + w.n.x * j, y: w.d.y * k + w.n.y * j }
  }
  return { hinge, length, lining: DOOR_LINING, direction, at: (degrees: number) => ({ x: hinge.x + direction(degrees).x * length, y: hinge.y + direction(degrees).y * length }) }
}

export function nextId(prefix: string, used: string[]) {
  let n = 1
  while (used.includes(`${prefix}-${n}`)) n++
  return `${prefix}-${n}`
}
