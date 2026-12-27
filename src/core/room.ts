/** Plan coordinates: x to the right, y down the page, in millimetres. Corners run clockwise on the page. */
export interface Point {
  x: number
  y: number
}
export type OpeningKind = 'door' | 'window' | 'opening'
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
}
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
}

export const MIN_WALL = 100
export const DEFAULT_HEIGHT = 2700

export const wallName = (index: number) => `Wall ${String.fromCharCode(65 + index)}`

type Sides = Pick<Room, 'corners' | 'openSides'>
const wallCache = new WeakMap<Sides, Wall[]>()

/** The sides of a room. Rooms are never changed in place, so each is worked out once. */
export function walls(room: Sides): Wall[] {
  let found = wallCache.get(room)
  if (!found) wallCache.set(room, (found = buildWalls(room)))
  return found
}

function buildWalls(room: Sides): Wall[] {
  return room.corners.map((a, index) => {
    const b = room.corners[(index + 1) % room.corners.length]!
    const length = Math.hypot(b.x - a.x, b.y - a.y)
    const d = { x: (b.x - a.x) / length, y: (b.y - a.y) / length }
    return { index, a, b, length, d, n: { x: -d.y, y: d.x }, open: room.openSides.includes(index) }
  })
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
  if (next.openings.some((o) => o.offset + o.width > lengths[o.wall]!.length + 1)) return null
  const shift = bounds(moved)
  return shifted(next, room, shift)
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
  const sides = walls(room)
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
  const next = shifted({ ...room, corners }, room, bounds(moved))
  const openings = room.openings.map((o) => ({ ...o, offset: keepPlace(room, next, o.wall, o.offset) }))
  const lengths = walls(next)
  if (openings.some((o) => o.offset < -1 || o.offset + o.width > lengths[o.wall]!.length + 1)) return null
  return { ...next, openings: openings.map((o) => ({ ...o, offset: Math.max(0, o.offset) })) }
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
  return { floor: signedArea(room.corners), wall: built - room.openings.reduce((sum, o) => sum + o.width * o.height, 0) }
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

/** Adds an opening in the middle of the longest free stretch of a wall, or returns null when none fits. */
export function addOpening(room: Room, wallIndex: number, kind: OpeningKind, size: { width: number; height: number; sill: number }): Room | null {
  const wall = walls(room)[wallIndex]
  if (!wall || wall.open) return null
  const taken = room.openings.filter((o) => o.wall === wallIndex).sort((a, b) => a.offset - b.offset)
  let best = { start: 0, length: 0 }
  let from = 0
  for (const next of [...taken, { offset: wall.length, width: 0 }]) {
    if (next.offset - from > best.length) best = { start: from, length: next.offset - from }
    from = next.offset + next.width
  }
  if (best.length < size.width || size.sill + size.height > room.height) return null
  const id = nextId(kind, room.openings.map((o) => o.id))
  const offset = Math.round(best.start + (best.length - size.width) / 2)
  return { ...room, openings: [...room.openings, { id, kind, wall: wallIndex, offset, ...size }] }
}

/** Changes one opening, refusing anything that leaves its wall or overlaps a neighbour. */
export function updateOpening(room: Room, id: string, change: Partial<Pick<Opening, 'offset' | 'width'>>): Room | null {
  const current = room.openings.find((o) => o.id === id)
  if (!current) return null
  const next = { ...current, ...change }
  const wall = walls(room)[next.wall]!
  if (next.width < 300 || next.offset < 0 || next.offset + next.width > wall.length + 1) return null
  const clash = room.openings.some((o) => o.id !== id && o.wall === next.wall && o.offset < next.offset + next.width && next.offset < o.offset + o.width)
  return clash ? null : { ...room, openings: room.openings.map((o) => (o.id === id ? next : o)) }
}

export function nextId(prefix: string, used: string[]) {
  let n = 1
  while (used.includes(`${prefix}-${n}`)) n++
  return `${prefix}-${n}`
}
