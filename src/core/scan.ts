import { bounds, isValidOutline, signedArea, walls, type Existing, type Opening, type OpeningKind, type Point, type Room } from './room'

/** What modules/room-scan returns: metres, in ARKit's world space, already flattened to the floor (x, z). */
export interface ScanSurface {
  id: string
  /** Wall this door or window belongs to, when RoomPlan knows it. */
  parentId?: string | null
  /** Centre of the surface. */
  x: number
  z: number
  /** Height of the centre above the world origin. */
  y: number
  /** Direction of the surface's width on the floor. */
  dx: number
  dz: number
  width: number
  height: number
}
export interface ScanObject extends Omit<ScanSurface, 'parentId'> {
  category: string
  depth: number
}
export interface RawScan {
  walls: ScanSurface[]
  doors: ScanSurface[]
  windows: ScanSurface[]
  openings: ScanSurface[]
  objects: ScanObject[]
}
export type ScanResult = { ok: true; room: Room; notes: string[] } | { ok: false; reason: string }

const KITCHEN_OBJECTS: Record<string, string> = {
  storage: 'Cabinet',
  refrigerator: 'Fridge',
  stove: 'Hob',
  oven: 'Oven',
  dishwasher: 'Dishwasher',
  sink: 'Sink',
  washerDryer: 'Washer',
  table: 'Table',
}

/** Longest gap, in mm, closed by extending a wall to its corner. */
const JOIN = 900

interface Seg {
  id: string
  a: Point
  b: Point
  height: number
}

/**
 * Turns separately detected walls into one closed outline:
 * straighten to the longest wall, chain walls end to end, then intersect neighbours for clean corners.
 * A gap wider than a doorway becomes an open side instead of an invented wall.
 */
export function roomFromScan(raw: RawScan): ScanResult {
  const usable = raw.walls.filter((w) => w.width >= 0.25)
  if (usable.length < 3) return { ok: false, reason: 'The scan found fewer than three walls. Scan again and point the phone at every wall.' }

  const longest = usable.reduce((best, w) => (w.width > best.width ? w : best))
  const turn = -Math.atan2(longest.dz, longest.dx)
  const rotate = (x: number, z: number): Point => ({
    x: (x * Math.cos(turn) - z * Math.sin(turn)) * 1000,
    y: (x * Math.sin(turn) + z * Math.cos(turn)) * 1000,
  })
  const angleOf = (s: { dx: number; dz: number }) => {
    const p = rotate(s.dx, s.dz)
    const angle = Math.atan2(p.y, p.x)
    const square = Math.round(angle / (Math.PI / 2)) * (Math.PI / 2)
    return Math.abs(angle - square) < (10 * Math.PI) / 180 ? square : angle
  }
  const segments: Seg[] = usable.map((w) => {
    const c = rotate(w.x, w.z)
    const angle = angleOf(w)
    const half = (w.width * 1000) / 2
    const v = { x: Math.cos(angle) * half, y: Math.sin(angle) * half }
    return { id: w.id, a: { x: c.x - v.x, y: c.y - v.y }, b: { x: c.x + v.x, y: c.y + v.y }, height: w.height * 1000 }
  })

  const chain = chainWalls(segments)
  const notes: string[] = []
  const corners: Point[] = []
  const wallIds: (string | null)[] = []
  chain.forEach((wall, i) => {
    const next = chain[(i + 1) % chain.length]!
    wallIds.push(wall.id)
    const meet = intersect(wall, next)
    if (!meet) {
      corners.push(wall.b, next.a)
      wallIds.push(null)
      return
    }
    // Ends within a doorway's width of the corner are extended to it; a longer gap stays an open side.
    if (dist(meet, wall.b) > JOIN) {
      corners.push(wall.b)
      wallIds.push(null)
    }
    corners.push(meet)
    if (dist(meet, next.a) > JOIN) {
      wallIds.push(null)
      corners.push(next.a)
    }
  })
  // corners[k] closes wall k, so shift by one: corner 0 must start wall 0.
  let outline = [corners[corners.length - 1]!, ...corners.slice(0, -1)]
  let ids = wallIds
  if (signedArea(outline) < 0) {
    outline = [...outline].reverse()
    ids = [...ids.slice(0, -1).reverse(), ids[ids.length - 1]!]
  }
  const cleaned = mergeShortSides(outline, ids)
  outline = cleaned.outline
  ids = cleaned.ids
  const origin = bounds(outline)
  const place = (p: Point): Point => ({ x: p.x - origin.minX, y: p.y - origin.minY })
  const snapped = outline.map(place).map((p) => ({ x: round10(p.x), y: round10(p.y) }))
  if (!isValidOutline(snapped)) return { ok: false, reason: 'The walls did not join into a closed room. Scan again slowly, keeping the corners in view.' }

  const openSides = ids.flatMap((id, i) => (id === null ? [i] : []))
  if (openSides.length) notes.push('Part of the room had no wall, so it is marked as an open side.')
  const height = round10(segments.reduce((max, s) => Math.max(max, s.height), 0))
  const room: Room = { corners: snapped, openSides, height, openings: [], existing: [], source: 'scan' }
  const sides = walls(room)
  const floor = Math.min(...usable.map((w) => w.y - w.height / 2))

  const attach = (kind: OpeningKind, list: ScanSurface[]) => {
    for (const s of list) {
      const c = place(rotate(s.x, s.z))
      const known = s.parentId ? ids.indexOf(s.parentId) : -1
      const side = known >= 0 ? sides[known]! : sides.filter((w) => !w.open).sort((p, q) => lineDistance(p, c) - lineDistance(q, c))[0]
      if (!side || (known < 0 && lineDistance(side, c) > 500)) continue
      const width = Math.min(round10(s.width * 1000), Math.floor(side.length))
      const centre = (c.x - side.a.x) * side.d.x + (c.y - side.a.y) * side.d.y
      const offset = Math.max(0, Math.min(round10(centre - width / 2), Math.floor(side.length - width)))
      const sill = kind === 'window' ? Math.max(0, round10((s.y - s.height / 2 - floor) * 1000)) : 0
      const clash = room.openings.some((o) => o.wall === side.index && o.offset < offset + width && offset < o.offset + o.width)
      if (clash || width < 300) {
        notes.push(`One ${kind} could not be placed. Check the openings below.`)
        continue
      }
      const opening: Opening = { id: `${kind}-${room.openings.filter((o) => o.kind === kind).length + 1}`, kind, wall: side.index, offset, width, sill, height: Math.min(round10(s.height * 1000), height - sill) }
      room.openings.push(opening)
    }
  }
  attach('door', raw.doors)
  attach('window', raw.windows)
  attach('opening', raw.openings)

  room.existing = raw.objects.flatMap((o): Existing[] => {
    const kind = KITCHEN_OBJECTS[o.category]
    if (!kind) return []
    const c = place(rotate(o.x, o.z))
    return [{ kind, x: Math.round(c.x), y: Math.round(c.y), width: round10(o.width * 1000), depth: round10(o.depth * 1000), angle: Math.round((angleOf(o) * 180) / Math.PI) }]
  })
  return { ok: true, room, notes: [...new Set(notes)] }
}

/** Walks from wall to wall, always to the nearest free end, flipping walls so each runs a → b. */
function chainWalls(segments: Seg[]): Seg[] {
  const rest = [...segments]
  const start = rest.splice(rest.reduce((best, s, i) => (dist(s.a, s.b) > dist(rest[best]!.a, rest[best]!.b) ? i : best), 0), 1)[0]!
  const chain = [start]
  while (rest.length) {
    const end = chain[chain.length - 1]!.b
    let pick = { index: 0, flip: false, d: Infinity }
    rest.forEach((s, index) => {
      if (dist(end, s.a) < pick.d) pick = { index, flip: false, d: dist(end, s.a) }
      if (dist(end, s.b) < pick.d) pick = { index, flip: true, d: dist(end, s.b) }
    })
    const next = rest.splice(pick.index, 1)[0]!
    chain.push(pick.flip ? { ...next, a: next.b, b: next.a } : next)
  }
  return chain
}

/** Removes sides under 100 mm, which are join noise rather than walls. */
function mergeShortSides(outline: Point[], ids: (string | null)[]) {
  const points = [...outline]
  const names = [...ids]
  for (let i = 0; i < points.length && points.length > 3; ) {
    if (dist(points[i]!, points[(i + 1) % points.length]!) < 100) {
      points.splice((i + 1) % points.length, 1)
      names.splice(i, 1)
      i = 0
    } else i++
  }
  return { outline: points, ids: names }
}

function intersect(p: Seg, q: Seg): Point | null {
  const r = { x: p.b.x - p.a.x, y: p.b.y - p.a.y }
  const s = { x: q.b.x - q.a.x, y: q.b.y - q.a.y }
  const denominator = r.x * s.y - r.y * s.x
  if (Math.abs(denominator) < 0.1 * Math.hypot(r.x, r.y) * Math.hypot(s.x, s.y)) return null
  const t = ((q.a.x - p.a.x) * s.y - (q.a.y - p.a.y) * s.x) / denominator
  return { x: p.a.x + t * r.x, y: p.a.y + t * r.y }
}
const dist = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.y - q.y)
const round10 = (v: number) => Math.round(v / 10) * 10
const lineDistance = (w: { a: Point; d: Point; n: Point; length: number }, p: Point) => {
  const along = (p.x - w.a.x) * w.d.x + (p.y - w.a.y) * w.d.y
  const off = Math.abs((p.x - w.a.x) * w.n.x + (p.y - w.a.y) * w.n.y)
  return off + Math.max(0, -along, along - w.length)
}
