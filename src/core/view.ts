import { backOf, hostOf, outline, wallDistance, walls, type Point, type Room, type Wall } from './room'

/** How one picture of the room maps to the real room and back. Every view edits the same millimetres through this. */
export interface Lens {
  kind: 'plan' | 'space' | 'wall'
  project: (p: Point, z: number) => Point
  /** The spot on the horizontal plane at height `z` under a point of the picture. */
  onFloor: (q: Point, z?: number) => Point
  /** The spot on a wall's face under a point of the picture, or null when the wall is seen edge on. */
  onWall: (q: Point, w: Wall) => { s: number; z: number } | null
  /** True when this face is towards the viewer. */
  sees: (w: Wall) => boolean
  /** The directions on plan that the right and up arrow keys point to. */
  right: Point
  up: Point
}

export const planLens: Lens = {
  kind: 'plan',
  project: (p) => p,
  onFloor: (q) => q,
  onWall: (q, w) => ({ s: (q.x - w.a.x) * w.d.x + (q.y - w.a.y) * w.d.y, z: 0 }),
  sees: () => true,
  right: { x: 1, y: 0 },
  up: { x: 0, y: -1 },
}

export function spaceLens(turn: number, tilt: number): Lens {
  const a = (turn * Math.PI) / 180
  const e = (tilt * Math.PI) / 180
  const [ca, sa, ce, se] = [Math.cos(a), Math.sin(a), Math.cos(e), Math.sin(e)]
  return {
    kind: 'space',
    project: (p, z) => ({ x: p.x * ca - p.y * sa, y: (p.x * sa + p.y * ca) * se - z * ce }),
    onFloor: (q, z = 0) => {
      const away = (q.y + z * ce) / se
      return { x: q.x * ca + away * sa, y: away * ca - q.x * sa }
    },
    onWall: (q, w) => {
      const k = w.d.x * ca - w.d.y * sa
      if (Math.abs(k) < 0.12) return null
      const s = (q.x - (w.a.x * ca - w.a.y * sa)) / k
      const p = { x: w.a.x + w.d.x * s, y: w.a.y + w.d.y * s }
      return { s, z: ((p.x * sa + p.y * ca) * se - q.y) / ce }
    },
    sees: (w) => w.n.x * sa + w.n.y * ca > (w.partition ? 0 : 0.02),
    right: { x: ca, y: -sa },
    up: { x: -sa, y: -ca },
  }
}

/** One wall seen straight on: across is along the wall, up is height. */
export function wallLens(host: Wall): Lens {
  return {
    kind: 'wall',
    project: (p, z) => ({ x: (p.x - host.a.x) * host.d.x + (p.y - host.a.y) * host.d.y, y: -z }),
    onFloor: (q) => ({ x: host.a.x + host.d.x * q.x + host.n.x * 300, y: host.a.y + host.d.y * q.x + host.n.y * 300 }),
    onWall: (q, w) => (w.index === host.index ? { s: q.x, z: -q.y } : w.partition && w.partition === host.partition ? { s: host.length - q.x, z: -q.y } : null),
    sees: (w) => w.index === host.index,
    right: host.d,
    up: { x: 0, y: 0 },
  }
}

/** The face of an opening's wall that this view shows. */
export function seenFace(room: Room, lens: Lens, index: number): Wall {
  const host = walls(room)[hostOf(room, index)]!
  const back = walls(room)[backOf(room, host.index)]!
  return !lens.sees(host) && lens.sees(back) ? back : host
}

/** The wall under a point of the picture: the one in front in 3D, the nearest one on plan. */
export function wallAt(room: Room, lens: Lens, q: Point): Wall | null {
  const solid = walls(room).filter((w) => !w.open && lens.sees(w))
  if (lens.kind !== 'plan') {
    const on = solid.flatMap((w) => {
      const at = lens.onWall(q, w)
      if (!at || at.s < 0 || at.s > w.length || at.z < 0 || at.z > room.height) return []
      // Nearer to the viewer is further against the "up" direction.
      return [{ w, near: -((w.a.x + w.d.x * at.s) * lens.up.x + (w.a.y + w.d.y * at.s) * lens.up.y) }]
    })
    if (on.length) return on.reduce((a, b) => (b.near > a.near ? b : a)).w
    if (lens.kind === 'wall') return solid[0] ?? null
  }
  const p = lens.onFloor(q)
  return solid.reduce<Wall | null>((best, w) => (best && wallDistance(best, p) <= wallDistance(w, p) ? best : w), null)
}

export interface Box { x: number; y: number; width: number; height: number }
export interface Size { width: number; height: number }
/** `x` and `y` are the middle of the view as a share of the picture, so they still hold when the picture changes. */
export interface Camera { zoom: number; x: number; y: number }
export const START: Camera = { zoom: 1, x: 0.5, y: 0.5 }
export const MIN_ZOOM = 0.7
export const MAX_ZOOM = 8

/** The part of a picture to show, and how the screen maps to it. */
export function frame(box: Box, size: Size, camera: Camera) {
  const scale = Math.min(size.width / box.width, size.height / box.height) * camera.zoom
  const view = { width: size.width / scale, height: size.height / scale }
  const x = box.x + camera.x * box.width - view.width / 2
  const y = box.y + camera.y * box.height - view.height / 2
  return {
    box: { x, y, ...view }, scale,
    toPicture: (p: Point): Point => ({ x: x + p.x / scale, y: y + p.y / scale }),
    toScreen: (p: Point): Point => ({ x: (p.x - x) * scale, y: (p.y - y) * scale }),
  }
}
/** Keeps the room in view: the picture's edge never comes further in than the edge of the screen. */
function hold(camera: Camera, box: Box, size: Size): Camera {
  const zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, camera.zoom))
  const { box: view } = frame(box, size, { ...camera, zoom })
  const keep = (at: number, part: number) => (part >= 1 ? 0.5 : Math.max(part / 2, Math.min(1 - part / 2, at)))
  return { zoom, x: keep(camera.x, view.width / box.width), y: keep(camera.y, view.height / box.height) }
}
/** Zooms so that the spot under `at` stays under it. A factor above 1 comes closer. */
export function zoomAt(camera: Camera, box: Box, size: Size, at: Point, factor: number): Camera {
  const spot = frame(box, size, camera).toPicture(at)
  const zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, camera.zoom * factor))
  const now = frame(box, size, { ...camera, zoom }).toPicture(at)
  return hold({ zoom, x: camera.x + (spot.x - now.x) / box.width, y: camera.y + (spot.y - now.y) / box.height }, box, size)
}
export function pan(camera: Camera, box: Box, size: Size, by: Point): Camera {
  const { scale } = frame(box, size, camera)
  return hold({ ...camera, x: camera.x - by.x / scale / box.width, y: camera.y - by.y / scale / box.height }, box, size)
}
/** Rolling the wheel up (a negative delta) comes closer. */
export const wheelZoom = (delta: number) => Math.exp(-Math.max(-150, Math.min(150, delta)) * 0.0018)

export const MIN_TILT = 14
export const MAX_TILT = 80
/** How much wall is seen from its inside at this angle, as a share of the best angle. */
export function insideSeen(room: Room, turn: number) {
  const seen = (t: number) => {
    const a = (t * Math.PI) / 180
    return outline(room).reduce((sum, w) => sum + (w.open ? 0 : w.length * Math.max(0, w.n.x * Math.sin(a) + w.n.y * Math.cos(a))), 0)
  }
  let best = 0
  for (let t = 0; t < 360; t += 15) best = Math.max(best, seen(t))
  return best ? seen(turn) / best : 1
}
const inside = (room: Room, turn: number) => insideSeen(room, turn) >= 0.2

/** Turns the view towards `to`, stopping before it shows mostly the backs of walls, and never below the floor. */
export function orbit(room: Room, from: { turn: number; tilt: number }, to: { turn: number; tilt: number }) {
  const tilt = Math.max(MIN_TILT, Math.min(MAX_TILT, to.tilt))
  if (!inside(room, from.turn)) return { turn: to.turn, tilt }
  const steps = Math.max(1, Math.ceil(Math.abs(to.turn - from.turn) / 2))
  let turn = from.turn
  for (let i = 1; i <= steps; i++) {
    const next = from.turn + ((to.turn - from.turn) * i) / steps
    if (!inside(room, next)) break
    turn = next
  }
  return { turn, tilt }
}
/** The next quarter turn that still looks into the room. */
export function quarterTurn(room: Room, turn: number) {
  for (let k = 1; k < 4; k++) if (inside(room, turn + 90 * k)) return turn + 90 * k
  return turn
}
