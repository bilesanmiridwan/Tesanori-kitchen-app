import { catalogue, specOf, type ItemKind } from './catalog'
import { footprint, problem, type Item } from './layout'
import { decor, SLOT_KEYS, slotOf, type Finish, type Slot } from './materials'
import type { Align } from './align'
import { sideId, type Dim } from './edit'
import { bounds, doorLeaf, HANDLES, hostOf, insideOutline, joinedTo, openingsOn, shapeRoom, slab, wallName, walls, wallsInside, type HandleKey, type Opening, type Point, type Room, type Wall } from './room'
import { formatLength, formatWidth, type Market } from './units'
import { insideSeen, spaceLens, type Lens } from './view'

/**
 * `holes` are cut right through a shape. `touch` marks an unseen area that only answers a tap, such as a doorway.
 * Shapes the app draws with react-native-svg and the quote PDF prints as plain SVG.
 */
export type Shape =
  | { t: 'poly'; pts: Point[]; fill?: string; stroke?: string; sw?: number; dash?: string; open?: boolean; opacity?: number; id?: string; slot?: Slot; holes?: Point[][]; touch?: boolean }
  | { t: 'text'; x: number; y: number; size: number; text: string; fill: string; rotate?: number; bold?: boolean }
export interface Drawing {
  shapes: Shape[]
  box: { x: number; y: number; width: number; height: number }
}
export interface Scene {
  room: Room
  items: Item[]
  market: Market
  finish: Finish
  /** A cabinet, opening or wall, by id. */
  selected?: string | null
  /** Set while the selected thing cannot stay where it is. */
  wrong?: boolean
}

const INK = '#1c2a1d'
const SOFT = '#5d675d'
const CLAY = '#c66b45'
const SAND = '#e6b896'
const MIST = '#c9cfc4'

/** Dark ink on paper for the quote PDF, or white line on green for the app, like the studio's project sheets. */
const SHEETS = {
  paper: { floor: '#fbfaf6', grid: '#e9e4d8', ink: INK, soft: SOFT, mark: CLAY, glass: '#ffffff', item: MIST, chosen: SAND, wrong: '#f3c9b8', tag: '#ffffff' },
  green: { floor: '#3b5334', grid: '#48613f', ink: '#f2efe7', soft: '#b4c2ab', mark: '#ffb27e', glass: '#344a2e', item: '#516a48', chosen: '#ffb27e', wrong: '#8a4a33', tag: '#1c2a1d' },
}

function colours(f: Finish) {
  const boards = Object.fromEntries(SLOT_KEYS.map((s) => [s, decor(f[s]).color])) as Record<Slot, string>
  return { ...boards, handle: (front: string) => (f.opening === 'push' ? null : luminance(front) > 110 ? '#262622' : '#c9b27a') }
}

/** The colour of a cabinet's front, and the choice that sets it. Steel appliances have none. */
function bodyOf(kind: ItemKind, market: Market, palette: ReturnType<typeof colours>): { body: string; slot: Slot | null } {
  const slot = slotOf(kind, market)
  if (!slot) return { body: '#b9bcb6', slot }
  return { body: palette[slot], slot }
}

/** Scaled plan. All coordinates are room millimetres, so a touch maps straight back to the room. */
export function planDrawing(scene: Scene, options: { existing?: boolean; labels?: boolean; sheet?: keyof typeof SHEETS } = {}): Drawing {
  const { room, items, market } = scene
  const look = SHEETS[options.sheet ?? 'paper']
  const { width, depth } = bounds(room.corners)
  const unit = Math.max(width, depth) / 100
  const shapes: Shape[] = [{ t: 'poly', pts: room.corners, fill: look.floor }]
  const spec = catalogue(market)
  const palette = colours(scene.finish)
  // Floor tiles, 600 mm or 2 ft, to give a sense of scale.
  const tile = market === 'US' ? 610 : 600
  for (const axis of ['x', 'y'] as const) {
    const on = (k: number, t: number) => (axis === 'x' ? { x: k, y: t } : { x: t, y: k })
    for (let k = tile; k < (axis === 'x' ? width : depth); k += tile) {
      const hits = crossings(room.corners, axis, k)
      for (let i = 0; i + 1 < hits.length; i += 2) shapes.push({ t: 'poly', pts: [on(k, hits[i]!), on(k, hits[i + 1]!)], open: true, stroke: look.grid, sw: unit * 0.2 })
    }
  }

  const sides = walls(room).slice(0, room.corners.length)
  for (const w of walls(room)) {
    if (hostOf(room, w.index) !== w.index) continue
    const at = (s: number, t: number): Point => ({ x: w.a.x + w.d.x * s + w.n.x * t, y: w.a.y + w.d.y * s + w.n.y * t })
    const on = scene.selected === (w.partition ?? sideId(w.index))
    const thick = w.thickness
    // Wall ends run on to close outside corners; at an inside corner they already overlap.
    const turnsOut = (a: Point, b: Point) => a.x * b.y - a.y * b.x > 0
    const inside = wallsInside(room).find((p) => p.id === w.partition)
    const next = (by: number) => sides[(w.index + sides.length + by) % sides.length]!
    const joint = (end: 'a' | 'b') => (joinedTo(room, inside!, end)?.partition ? thick / 2 : 0)
    const lead = inside ? joint('a') : turnsOut(next(-1).d, w.d) ? next(-1).thickness : 0
    const tail = inside ? joint('b') : turnsOut(w.d, next(1).d) ? next(1).thickness : 0
    if (w.open) shapes.push({ t: 'poly', pts: [at(0, 0), at(w.length, 0)], open: true, stroke: look.soft, sw: unit * 0.6, dash: `${unit * 2} ${unit * 1.5}` })
    else {
      let from = -lead
      const holes = room.openings.filter((o) => o.wall === w.index).sort((a, b) => a.offset - b.offset)
      const solid = (a: number, b: number) => b > a && shapes.push({ t: 'poly', pts: [at(a, -thick), at(b, -thick), at(b, 0), at(a, 0)], fill: on ? (scene.wrong ? look.wrong : look.mark) : look.ink })
      for (const o of holes) {
        solid(from, o.offset)
        from = o.offset + o.width
        const picked = scene.selected === o.id
        const pen = picked ? look.mark : look.ink
        const across = [at(o.offset, -thick), at(from, -thick), at(from, 0), at(o.offset, 0)]
        if (picked) shapes.push({ t: 'poly', pts: across, fill: scene.wrong ? look.wrong : look.chosen, stroke: look.mark, sw: unit * 0.4 })
        if (o.kind === 'window') {
          if (!picked) shapes.push({ t: 'poly', pts: across, fill: look.glass, stroke: look.ink, sw: unit * 0.25 })
          shapes.push({ t: 'poly', pts: [at(o.offset, -thick / 2), at(from, -thick / 2)], open: true, stroke: picked ? INK : look.ink, sw: unit * 0.25 })
        }
        if (o.kind === 'door') {
          const leaf = doorLeaf(w, o)
          shapes.push({ t: 'poly', pts: Array.from({ length: 13 }, (_, i) => leaf.at((i / 12) * 90)), open: true, stroke: picked ? look.mark : look.soft, sw: unit * 0.25 })
          shapes.push({ t: 'poly', pts: [leaf.hinge, leaf.at(90)], open: true, stroke: pen, sw: unit * 0.7 })
        }
      }
      solid(from, w.length + tail)
    }
    if (inside) {
      if (options.labels !== false && !on) shapes.push({ t: 'text', ...at(w.length / 2, unit * 2.4), size: unit * 2.6, text: `${wallName(w.index, room).slice(5)}  ${formatLength(w.length, market)}`, fill: on ? look.mark : look.ink, rotate: upright(w.d), bold: true })
      continue
    }
    if (options.labels !== false) {
      const color = on ? look.mark : look.ink
      const angle = upright(w.d)
      const dimension = (from: number, to: number, away: number, size: number, text: string, bold = false) => {
        const t = -thick - unit * away
        const wide = text.length * size * 0.62 + unit * 1.6
        const middle = (from + to) / 2
        const rule = { t: 'poly' as const, open: true, stroke: on ? look.mark : look.soft, sw: unit * 0.22 }
        const room = to - from > wide + unit * 2
        if (room) {
          shapes.push({ ...rule, pts: [at(from, t), at(middle - wide / 2, t)] }, { ...rule, pts: [at(middle + wide / 2, t), at(to, t)] })
          shapes.push({ t: 'text', ...at(middle, t), size, text, fill: color, rotate: angle, bold })
        } else shapes.push({ ...rule, pts: [at(from, t), at(to, t)] })
        for (const end of [from, to]) shapes.push({ ...rule, pts: [at(end, t - unit), at(end, t + unit)] })
      }
      const cuts = w.open ? [] : room.openings.filter((o) => o.wall === w.index).flatMap((o) => [o.offset, o.offset + o.width])
      const stops = [0, ...cuts.sort((x, y) => x - y), w.length].filter((v, i, all) => i === 0 || v - all[i - 1]! > 1)
      const split = stops.length > 2
      if (split) for (let i = 0; i + 1 < stops.length; i++) dimension(stops[i]!, stops[i + 1]!, 3, unit * 2.7, formatLength(stops[i + 1]! - stops[i]!, market).replace(' mm', ''))
      dimension(0, w.length, split ? 7.5 : 4.5, unit * 3.2, `${wallName(w.index, room).slice(5)}  ${formatLength(w.length, market)}`, true)
    }
  }
  if (options.existing) for (const e of room.existing) {
    const a = (e.angle * Math.PI) / 180
    const pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]) => ({ x: e.x + (Math.cos(a) * s! * e.width - Math.sin(a) * t! * e.depth) / 2, y: e.y + (Math.sin(a) * s! * e.width + Math.cos(a) * t! * e.depth) / 2 }))
    shapes.push({ t: 'poly', pts, stroke: look.soft, sw: unit * 0.3, dash: `${unit} ${unit * 0.8}` })
    shapes.push({ t: 'text', x: e.x, y: e.y, size: unit * 2.4, text: e.kind, fill: look.soft })
  }
  const order = [...items].sort((a, b) => spec[a.kind].z - spec[b.kind].z || Number(a.id === scene.selected) - Number(b.id === scene.selected))
  for (const item of order) {
    const f = footprint(room, market, item)
    const chosen = item.id === scene.selected
    const wrong = problem(room, market, item, items) !== null
    const upper = f.spec.group === 'Wall'
    const at = (s: number, t: number): Point => ({ x: f.origin.x + f.u.x * s + f.v.x * t, y: f.origin.y + f.u.y * s + f.v.y * t })
    shapes.push({
      t: 'poly', pts: f.corners,
      fill: wrong ? look.wrong : chosen ? look.chosen : upper ? undefined : f.spec.worktop && look === SHEETS.paper ? palette.worktop : look.item,
      stroke: wrong ? look.mark : chosen ? look.ink : upper ? look.soft : look.ink, sw: unit * (chosen ? 0.7 : 0.35), dash: upper && !chosen ? `${unit} ${unit * 0.8}` : undefined,
    })
    if (upper) continue
    const pen = chosen ? INK : look.ink
    const line = (pts: Point[], open = false) => shapes.push({ t: 'poly', pts, open, stroke: pen, sw: unit * 0.3, fill: open ? undefined : chosen ? look.chosen : look.glass })
    if (item.kind === 'sink') line([at(item.width * 0.18, 110), at(item.width * 0.82, 110), at(item.width * 0.82, 480), at(item.width * 0.18, 480)])
    if (item.kind === 'hob') for (const [s, t] of [[0.28, 170], [0.72, 170], [0.28, 420], [0.72, 420]] as const) line(ring(at(item.width * s, t), 80))
    if (!['base', 'drawers', 'sink', 'hob'].includes(item.kind)) shapes.push({ t: 'text', ...f.centre, size: unit * 2.4, text: f.spec.short, fill: pen })
  }
  const pad = options.labels === false ? unit * 4 : 100 + unit * 10
  // Room for doors that swing outwards, past the lengths.
  const reach = room.openings.filter((o) => o.kind === 'door').map((o) => doorLeaf(walls(room)[o.wall]!, o).at(90))
  const x0 = Math.min(-pad, ...reach.map((p) => p.x - unit * 2))
  const y0 = Math.min(-pad, ...reach.map((p) => p.y - unit * 2))
  const x1 = Math.max(width + pad, ...reach.map((p) => p.x + unit * 2))
  const y1 = Math.max(depth + pad, ...reach.map((p) => p.y + unit * 2))
  return { shapes, box: { x: x0, y: y0, width: x1 - x0, height: y1 - y0 } }
}

/** The angle for text along a wall, never upside down. */
function upright(d: Point) {
  const angle = (Math.atan2(d.y, d.x) * 180) / Math.PI
  return angle > 90.5 || angle < -89.5 ? angle + 180 : angle
}

/** Lines from each reference (the dot) to the selected thing (the tick). `px` is one screen point in picture units. */
export function guides(list: Dim[], lens: Lens, px: number): Shape[] {
  const mark = SHEETS.green.mark
  return list.flatMap((d): Shape[] => {
    const [a, b] = [lens.project(d.from, d.z), lens.project(d.to, d.z)]
    const long = Math.hypot(b.x - a.x, b.y - a.y)
    if (long < px) return []
    const n = { x: (-(b.y - a.y) / long) * px * 5, y: ((b.x - a.x) / long) * px * 5 }
    return [
      { t: 'poly', pts: [a, b], open: true, stroke: '#1c2a1d', sw: px * 4, opacity: 0.55 },
      { t: 'poly', pts: [a, b], open: true, stroke: mark, sw: px * 1.6 },
      { t: 'poly', pts: [{ x: b.x - n.x, y: b.y - n.y }, { x: b.x + n.x, y: b.y + n.y }], open: true, stroke: mark, sw: px * 1.6 },
      { t: 'poly', pts: ring(a, px * 4.5), fill: mark, stroke: '#1c2a1d', sw: px },
    ]
  })
}
const LINE = '#ffe08a'
/** Dashed lines showing what the thing being placed lines up with. */
export function alignLines(list: Align[], lens: Lens, px: number): Shape[] {
  return list.flatMap(({ a, b, z }): Shape[] => {
    const pts = [lens.project(a, z), lens.project(b, z)]
    if (Math.hypot(pts[1]!.x - pts[0]!.x, pts[1]!.y - pts[0]!.y) < px * 4) return []
    return [{ t: 'poly', pts, open: true, stroke: '#1c2a1d', sw: px * 5, opacity: 0.7 }, { t: 'poly', pts, open: true, stroke: LINE, sw: px * 2.2, dash: `${px * 7} ${px * 5}` }]
  })
}
/** The wall that a new wall will join, picked out along its foot. */
export function wallMark(w: Wall, lens: Lens, px: number): Shape[] {
  const pts = slab(w).map((p) => lens.project(p, 0))
  return [{ t: 'poly', pts, stroke: '#1c2a1d', sw: px * 5, opacity: 0.7 }, { t: 'poly', pts, fill: LINE, opacity: 0.45 }, { t: 'poly', pts, stroke: LINE, sw: px * 2.5 }]
}
/** An arrowhead at the end of a wall being drawn, showing which way it runs. */
export function arrow(from: Point, to: Point, lens: Lens, px: number): Shape[] {
  const [a, b] = [lens.project(from, 0), lens.project(to, 0)]
  const long = Math.hypot(b.x - a.x, b.y - a.y)
  if (long < px * 20) return []
  const d = { x: (b.x - a.x) / long, y: (b.y - a.y) / long }
  const at = (back: number, side: number) => ({ x: b.x - d.x * back * px - d.y * side * px, y: b.y - d.y * back * px + d.x * side * px })
  return [{ t: 'poly', pts: [at(-3, 0), at(14, 9), at(14, -9)], fill: LINE, stroke: '#1c2a1d', sw: px * 1.5 }]
}
/** A ring where a wall being drawn will join another. */
export const joinMark = (p: Point, lens: Lens, px: number): Shape => ({ t: 'poly', pts: ring(lens.project(p, 0), px * 10), stroke: SHEETS.green.mark, sw: px * 3 })

/** Where a grid line crosses an outline, in order. */
function crossings(corners: Point[], axis: 'x' | 'y', k: number) {
  const other = axis === 'x' ? 'y' : 'x'
  const hits: number[] = []
  corners.forEach((a, i) => {
    const b = corners[(i + 1) % corners.length]!
    if (a[axis] > k !== b[axis] > k) hits.push(a[other] + ((k - a[axis]) / (b[axis] - a[axis])) * (b[other] - a[other]))
  })
  return hits.sort((x, y) => x - y)
}

const BLANK: Room = { ...shapeRoom('rectangle', 6000, 6000), openSides: [0, 1, 2, 3] }

/** A picture of one cabinet for the catalogue, in the design's own colours. */
export function itemDrawing(kind: ItemKind, market: Market, finish: Finish): Drawing {
  const item: Item = { id: kind, kind, width: catalogue(market)[kind].widths[0]!, wall: kind === 'island' ? null : 0, offset: 2000, x: 3000, y: 3000, turned: false }
  return cropped(spaceDrawing({ room: BLANK, items: [item], market, finish }, 35, 24).shapes.slice(1))
}

/** Frames a still picture closely. The turning view needs its wider frame. */
export function cropped(shapes: Shape[]): Drawing {
  const pts = shapes.flatMap((s) => (s.t === 'poly' ? s.pts : []))
  const { minX, minY, width, depth } = bounds(pts)
  return { shapes, box: { x: minX - 30, y: minY - 30, width: width + 60, height: depth + 60 } }
}

/** The same picture as line work only: every face becomes the colour of the sheet. */
export const lineArt = ({ shapes, box }: Drawing, sheet: string, ink: string): Drawing => ({
  box,
  shapes: shapes.map((s) => (s.t === 'text' ? { ...s, fill: ink } : { ...s, fill: s.fill && sheet, stroke: ink, sw: 6 })),
})

const ring = (c: Point, r: number) => Array.from({ length: 16 }, (_, i) => ({ x: c.x + Math.cos((i * Math.PI) / 8) * r, y: c.y + Math.sin((i * Math.PI) / 8) * r }))

type Poly = Extract<Shape, { t: 'poly' }>
/** How far doors stand open in 3D. The plan draws the full quarter circle. */
const OPEN = 70

/** The handle on a door leaf. `at` takes the distance from the hinge, the height, and how far it stands out. */
function hardware(shapes: Shape[], style: HandleKey, length: number, at: (u: number, z: number, out: number) => Point) {
  const u = length - 65
  const metal = '#3a3d38'
  const bar = (pts: Point[], sw: number, stroke = metal) => shapes.push({ t: 'poly', pts, open: true, stroke, sw })
  const disc = (r: number, out: number, fill: string) => shapes.push({ t: 'poly', pts: Array.from({ length: 16 }, (_, i) => at(u + Math.cos((i * Math.PI) / 8) * r, 1000 + Math.sin((i * Math.PI) / 8) * r, out)), fill, stroke: '#1f211e', sw: 4 })
  if (style === 'lever') {
    disc(28, 6, metal)
    bar([at(u, 1000, 6), at(u, 1000, 50), at(u - 130, 1000, 50)], 24)
    bar([at(u - 6, 1006, 50), at(u - 124, 1006, 50)], 6, '#8b8f86')
  } else if (style === 'knob') {
    disc(34, 4, '#6d5a35')
    bar([at(u, 1000, 4), at(u, 1000, 45)], 26, '#6d5a35')
    disc(33, 60, '#b8975a')
    disc(13, 66, '#dcc48f')
  } else {
    const [z0, z1] = style === 'pull' ? [850, 1150] : [450, 1650]
    for (const z of [z0 + 25, z1 - 25]) bar([at(u, z, 0), at(u, z, 50)], 16)
    bar([at(u, z0, 50), at(u, z1, 50)], 26)
    bar([at(u - 5, z0 + 12, 50), at(u - 5, z1 - 12, 50)], 6, '#8b8f86')
  }
}

/** A close picture of one handle on a door, for choosing it. */
export function handleDrawing(style: HandleKey): Drawing {
  const [w, h, mid, middle] = style === 'bar' ? [1300, 1300, 1050, 165] : [390, 390, 1000, style === 'lever' ? 115 : 165]
  const x0 = middle - w / 2
  // The door runs past the picture on every side, whatever the shape of the tile.
  const shapes: Shape[] = [{ t: 'poly', pts: [{ x: x0 - w * 4, y: -mid - h * 4 }, { x: x0 + w * 5, y: -mid - h * 4 }, { x: x0 + w * 5, y: -mid + h * 4 }, { x: x0 - w * 4, y: -mid + h * 4 }], fill: '#e4d8c3' }]
  hardware(shapes, style, 240, (u, z, out) => ({ x: u - out * 0.25, y: -z + out * 0.2 }))
  return { shapes, box: { x: x0, y: -mid - h / 2, width: w, height: h } }
}
export const HANDLE_KEYS = Object.keys(HANDLES) as HandleKey[]

interface Solid {
  plan: Point[]
  z0: number
  z1: number
  id?: string
  draw: () => void
}

/**
 * Axonometric view. Walls facing away from the viewer are left out, so the kitchen is always visible.
 * `turn` rotates the room and `tilt` raises the eye, both in degrees.
 */
export function spaceDrawing(scene: Scene, turn: number, tilt: number): Drawing {
  const { room, items, market } = scene
  const palette = colours(scene.finish)
  const lens = spaceLens(turn, tilt)
  const project = lens.project
  const toViewer = { x: -lens.up.x, y: -lens.up.y }
  const facing = (n: Point) => n.x * toViewer.x + n.y * toViewer.y
  const shapes: Shape[] = []
  const face = (pts: [Point, number][], fill: string, stroke = INK, sw = 5, more: Partial<Poly> = {}) => shapes.push({ t: 'poly', pts: pts.map(([p, z]) => project(p, z)), fill, stroke, sw, ...more })
  /** Marks the last face with the part of the kitchen it shows, so a tap can find it. */
  const tag = (slot: Slot) => {
    const last = shapes[shapes.length - 1]
    if (last?.t === 'poly') last.slot = slot
  }
  const solids: Solid[] = []
  const spec = catalogue(market)

  const sides = walls(room)
  const shown = (w: Wall) => !w.open && (lens.sees(w) || (!!w.partition && hostOf(room, w.index) === w.index && facing(w.n) === 0))
  for (const w of sides) {
    const inside = wallsInside(room).find((p) => p.id === w.partition)
    const holes = openingsOn(room, w.index)
    const at = (s: number, t = 0): Point => ({ x: w.a.x + w.d.x * s + w.n.x * t, y: w.a.y + w.d.y * s + w.n.y * t })
    const seen = shown(w)
    // A door being edited stays in view even when its wall is cut away.
    for (const o of holes) if (o.kind === 'door' && (seen || (!inside && scene.selected === o.id))) solids.push(leafSolid(w, o))
    if (!seen) {
      const o = !inside && !w.open && holes.find((x) => x.id === scene.selected)
      if (o) solids.push({ plan: slab(w), z0: o.sill, z1: o.sill + o.height, id: o.id, draw: () => shapes.push({ t: 'poly', pts: [[o.offset, o.sill], [o.offset + o.width, o.sill], [o.offset + o.width, o.sill + o.height], [o.offset, o.sill + o.height]].map(([s, z]) => project(at(s!), z!)), stroke: scene.wrong ? '#d2452d' : CLAY, sw: 22, touch: false }) })
      continue
    }
    const T = w.thickness
    const id = w.partition ?? sideId(w.index)
    const on = scene.selected === id
    const paint = on && scene.wrong ? '#e39a80' : shade('#ece7dc', 0.93 + 0.07 * Math.abs(w.d.x))
    const pen = on ? CLAY : SOFT
    // Walls inside the room are see-through, so the kitchen behind them can still be worked on.
    const opacity = inside ? 0.62 : undefined
    const joins = (end: 'a' | 'b') => {
      if (inside) {
        const other = joinedTo(room, inside, end)
        return { closed: !!other && (!!other.partition || shown(other)), run: other?.partition ? T / 2 : 0 }
      }
      const n = room.corners.length
      const other = sides[(w.index + (end === 'a' ? n - 1 : 1)) % n]!
      const [p, q] = end === 'a' ? [other, w] : [w, other]
      const closed = shown(other)
      return { closed, run: closed && p.d.x * q.d.y - p.d.y * q.d.x > 0 ? other.thickness : 0 }
    }
    const [first, last] = [joins('a'), joins('b')]
    const quad = (s0: number, s1: number, z0: number, z1: number, t = 0): [Point, number][] => [[at(s0, t), z0], [at(s1, t), z0], [at(s1, t), z1], [at(s0, t), z1]]
    const flat = (pts: [Point, number][]) => pts.map(([p, z]) => project(p, z))
    const trim = inside ? Math.min(w.length / 3, T) : 0
    solids.push({
      plan: slab(w, trim), z0: 0, z1: room.height, id,
      draw: () => {
        // What shows through each hole: the wall's own thickness, then glass. A plain opening stays empty.
        for (const o of holes) {
          const lining = o.kind === 'door' ? doorLeaf(w, o).lining : 0
          const [s0, s1, z0, z1] = [o.offset + lining, o.offset + o.width - lining, o.sill, o.sill + o.height - lining]
          const side = o.kind === 'opening' ? shade(paint, 0.86) : '#f6f2e8'
          const own = { id: o.id }
          face([[at(s0), z0], [at(s1), z0], [at(s1, -T), z0], [at(s0, -T), z0]], o.sill ? shade(side, 1.02) : '#d9cdb8', SOFT, 3, own)
          if (facing(w.d) > 0.01) face([[at(s0), z0], [at(s0, -T), z0], [at(s0, -T), z1], [at(s0), z1]], shade(side, 0.92), SOFT, 3, own)
          if (facing(w.d) < -0.01) face([[at(s1), z0], [at(s1, -T), z0], [at(s1, -T), z1], [at(s1), z1]], shade(side, 0.92), SOFT, 3, own)
          if (o.kind === 'window') {
            const bar = 45
            face(quad(s0, s1, z0, z1, -T / 2), '#dfe8e6', 'none', 0, { ...own, opacity: 0.6 })
            face(quad(s0, s1, z0, z1, -T / 2), '#f6f2e8', INK, 4, { ...own, holes: [flat(quad(s0 + bar, (s0 + s1 - bar) / 2, z0 + bar, z1 - bar, -T / 2)), flat(quad((s0 + s1 + bar) / 2, s1 - bar, z0 + bar, z1 - bar, -T / 2))] })
          }
        }
        const cuts = holes.map((o) => ({ s0: o.offset, s1: o.offset + o.width, z0: o.sill, z1: o.sill + o.height }))
        face(quad(0, w.length, 0, room.height), paint, pen, on ? 14 : 4, { opacity, holes: cuts.map((c) => flat(quad(c.s0, c.s1, c.z0, c.z1))) })
        for (const i of items) if (i.wall === w.index && spec[i.kind].worktop) {
          const [s0, s1, z0, z1] = [i.offset, i.offset + i.width, spec.base.height, spec.wall.z]
          const over = cuts.map((c) => ({ s0: Math.max(s0, c.s0), s1: Math.min(s1, c.s1), z0: Math.max(z0, c.z0), z1: Math.min(z1, c.z1) })).filter((c) => c.s1 > c.s0 && c.z1 > c.z0)
          face(quad(s0, s1, z0, z1), palette.splashback, palette.splashback, 4, { holes: over.map((c) => flat(quad(c.s0, c.s1, c.z0, c.z1))) })
          tag('splashback')
        }
        for (const o of holes) {
          const picked = scene.selected === o.id
          const line = picked ? (scene.wrong ? '#d2452d' : CLAY) : INK
          const [s0, s1, top] = [o.offset, o.offset + o.width, o.sill + o.height]
          if (o.kind === 'door') {
            const k = doorLeaf(w, o).lining
            face([[at(s0), 0], [at(s0), top], [at(s1), top], [at(s1), 0], [at(s1 - k), 0], [at(s1 - k), top - k], [at(s0 + k), top - k], [at(s0 + k), 0]], '#f6f2e8', line, picked ? 12 : 4, { id: o.id })
          } else if (picked) shapes.push({ t: 'poly', pts: flat(quad(s0, s1, o.sill, top)), stroke: line, sw: 16, id: o.id })
          shapes.push({ t: 'poly', pts: flat(quad(s0, s1, o.sill, top)), id: o.id, touch: true })
        }
        const H = room.height
        face([[at(-first.run), H], [at(w.length + last.run), H], [at(w.length + last.run, -T), H], [at(-first.run, -T), H]], shade(paint, on ? 0.95 : 1.03), pen, 4)
        if (!last.closed && facing(w.d) > 0.01) face([[at(w.length), 0], [at(w.length, -T), 0], [at(w.length, -T), H], [at(w.length), H]], shade(paint, 0.88), pen, 4)
        if (!first.closed && facing(w.d) < -0.01) face([[at(0), 0], [at(0, -T), 0], [at(0, -T), H], [at(0), H]], shade(paint, 0.88), pen, 4)
      },
    })
  }

  /** The door itself, standing open on the side it swings to. */
  function leafSolid(w: Wall, o: Opening): Solid {
    const leaf = doorLeaf(w, o)
    const [dir, back] = [leaf.direction(OPEN), leaf.direction(OPEN - 90)]
    const at = (u: number, out: number): Point => ({ x: leaf.hinge.x + dir.x * u + back.x * out, y: leaf.hinge.y + dir.y * u + back.y * out })
    const top = o.height - leaf.lining - 4
    const thick = 40
    const line = scene.selected === o.id ? (scene.wrong ? '#d2452d' : CLAY) : INK
    const sw = scene.selected === o.id ? 12 : 5
    return {
      plan: [at(0, 0), at(leaf.length, 0), at(leaf.length, thick), at(0, thick)], z0: 0, z1: top, id: o.id,
      draw: () => {
        const upright = (p: Point, q: Point, k: number) => face([[p, 8], [q, 8], [q, top], [p, top]], shade('#e4d8c3', k), line, sw)
        if (facing(dir) > 0.01) upright(at(leaf.length, 0), at(leaf.length, thick), 0.84)
        if (facing(dir) < -0.01) upright(at(0, 0), at(0, thick), 0.84)
        const rear = facing(back) > 0
        upright(at(0, rear ? thick : 0), at(leaf.length, rear ? thick : 0), 1)
        const panel = (u: number, z: number) => project(at(u, rear ? thick : 0), z)
        for (const [z0, z1] of [[180, 900], [1080, top - 160]] as const) shapes.push({ t: 'poly', pts: [panel(120, z0), panel(leaf.length - 120, z0), panel(leaf.length - 120, z1), panel(120, z1)], stroke: shade('#e4d8c3', 0.72), sw: 6 })
        face([[at(0, 0), top], [at(leaf.length, 0), top], [at(leaf.length, thick), top], [at(0, thick), top]], shade('#e4d8c3', 1.05), line, sw)
        hardware(shapes, o.handle ?? 'lever', leaf.length, (u, z, out) => project(at(u, rear ? thick + out : -out), z))
      },
    }
  }

  for (const item of items) {
    const f = footprint(room, market, item)
    const chosen = item.id === scene.selected
    const at = (s: number, t: number): Point => ({ x: f.origin.x + f.u.x * s + f.v.x * t, y: f.origin.y + f.u.y * s + f.v.y * t })
    const { z, height } = f.spec
    const top = z + height
    const slab = f.spec.worktop ? 40 : 0
    const { body, slot } = bodyOf(item.kind, market, palette)
    const line = chosen ? (scene.wrong ? '#d2452d' : CLAY) : contrast(body)
    const sw = chosen ? 14 : 5
    solids.push({
      plan: f.corners, z0: z, z1: top, id: item.id,
      draw: () => {
        const sides: [Point, [number, number], [number, number], number, boolean][] = [
          [f.v, [0, f.depth], [f.width, f.depth], 1, true],
          [{ x: -f.v.x, y: -f.v.y }, [0, 0], [f.width, 0], 0.9, false],
          [f.u, [f.width, 0], [f.width, f.depth], 0.86, false],
          [{ x: -f.u.x, y: -f.u.y }, [0, 0], [0, f.depth], 0.82, false],
        ]
        for (const [n, p, q, light, front] of sides) {
          if (facing(n) <= 0.01) continue
          const [A, B] = [at(...p), at(...q)]
          face([[A, z], [B, z], [B, top - slab], [A, top - slab]], shade(body, light), line, sw)
          if (slot) tag(slot)
          if (slab) {
            face([[A, top - slab], [B, top - slab], [B, top], [A, top]], shade(palette.worktop, light), line, sw)
            tag('worktop')
          }
          if (front) fronts(shapes, palette.handle(body), item, f.width, z, top - slab, (s, h) => project(at(s, f.depth), h), line)
        }
        face([[at(0, 0), top], [at(f.width, 0), top], [at(f.width, f.depth), top], [at(0, f.depth), top]], slab ? palette.worktop : shade(body, 1.06), line, sw)
        if (slab || slot) tag(slab ? 'worktop' : slot!)
        const flat = (pts: Point[], fill: string) => shapes.push({ t: 'poly', pts: pts.map((p) => project(p, top)), fill, stroke: INK, sw: 4 })
        if (item.kind === 'sink') flat([at(f.width * 0.18, 110), at(f.width * 0.82, 110), at(f.width * 0.82, 480), at(f.width * 0.18, 480)], '#9fa49d')
        if (item.kind === 'hob') {
          flat([at(f.width * 0.06, 60), at(f.width * 0.94, 60), at(f.width * 0.94, 540), at(f.width * 0.06, 540)], '#262b27')
          for (const [s, t] of [[0.28, 180], [0.72, 180], [0.28, 420], [0.72, 420]] as const) shapes.push({ t: 'poly', pts: ring(at(f.width * s, t), 75).map((p) => project(p, top)), stroke: '#9fa49d', sw: 6 })
        }
      },
    })
  }

  shapes.push({ t: 'poly', pts: room.corners.map((p) => project(p, 0)), fill: '#d9cdb8', stroke: SOFT, sw: 6 })
  for (const s of backToFront(solids, toViewer)) {
    const from = shapes.length
    s.draw()
    if (s.id) for (const shape of shapes.slice(from)) if (shape.t === 'poly' && shape.slot !== 'splashback') shape.id ??= s.id
  }

  // Frame the full turning circle, so the view does not jump in size while it rotates.
  const { width, depth } = bounds(room.corners)
  const centre = project({ x: width / 2, y: depth / 2 }, 0)
  // A door that opens away from the viewer is behind its wall, so while it is selected its leaf shows through as an outline.
  const away = room.openings.find((o) => o.id === scene.selected && o.kind === 'door' && shown(sides[o.wall]!) && facing(doorLeaf(sides[o.wall]!, o).direction(90)) < 0)
  if (away) {
    const leaf = doorLeaf(sides[away.wall]!, away)
    const top = away.height - leaf.lining
    shapes.push({ t: 'poly', pts: [project(leaf.hinge, 0), project(leaf.at(OPEN), 0), project(leaf.at(OPEN), top), project(leaf.hinge, top)], fill: '#e4d8c3', opacity: 0.35, id: away.id })
    shapes.push({ t: 'poly', pts: [project(leaf.hinge, 0), project(leaf.at(OPEN), 0), project(leaf.at(OPEN), top), project(leaf.hinge, top)], stroke: CLAY, sw: 14, dash: '50 35' })
    hardware(shapes, away.handle ?? 'lever', leaf.length, (u, z) => { const d = leaf.direction(OPEN); return project({ x: leaf.hinge.x + d.x * u, y: leaf.hinge.y + d.y * u }, z) })
  }
  const outside = Math.max(...sides.map((w) => w.thickness), 0)
  const reach = Math.hypot(width, depth) / 2 + 50 + outside
  const [ce, se] = [Math.cos((tilt * Math.PI) / 180), Math.sin((tilt * Math.PI) / 180)]
  const up = room.height * ce
  return { shapes, box: { x: centre.x - reach, y: centre.y - reach * se - up, width: reach * 2, height: reach * 2 * se + up + 60 } }
}

/** Doors, drawers and handles on the front of a cabinet. `at` maps along the front and up it. */
function fronts(shapes: Shape[], handle: string | null, item: Item, width: number, z0: number, z1: number, at: (s: number, h: number) => Point, line: string) {
  const stroke = (pts: Point[], color = line, sw = 5) => shapes.push({ t: 'poly', pts, open: true, stroke: color, sw })
  const plinth = item.kind === 'hood' || item.kind === 'wall' ? z0 : z0 + 100
  if (plinth !== z0) stroke([at(0, plinth), at(width, plinth)])
  const pull = (s0: number, s1: number, h0: number, h1: number) => handle && stroke([at(s0, h0), at(s1, h1)], handle, 16)
  if (item.kind === 'drawers') {
    for (const part of [0.4, 0.72]) stroke([at(0, plinth + (z1 - plinth) * part), at(width, plinth + (z1 - plinth) * part)])
    for (const part of [0.34, 0.66, 0.93]) pull(width * 0.38, width * 0.62, plinth + (z1 - plinth) * part, plinth + (z1 - plinth) * part)
  } else if (item.kind === 'fridge') {
    const split = z0 + (z1 - z0) * 0.38
    stroke([at(0, split), at(width, split)])
    pull(width * 0.1, width * 0.1, split + 80, split + 480)
    pull(width * 0.1, width * 0.1, split - 380, split - 80)
  } else if (item.kind === 'hob') {
    const lip = z1 - 130
    stroke([at(0, lip), at(width, lip)])
    shapes.push({ t: 'poly', pts: [at(width * 0.12, plinth + 110), at(width * 0.88, plinth + 110), at(width * 0.88, lip - 110), at(width * 0.12, lip - 110)], fill: '#2a2f2b', stroke: line, sw: 4 })
    pull(width * 0.15, width * 0.85, lip - 55, lip - 55)
  } else if (item.kind === 'dishwasher') pull(width * 0.2, width * 0.8, z1 - 90, z1 - 90)
  else if (item.kind !== 'hood') {
    const doors = Math.max(1, Math.round(width / 480))
    for (let i = 0; i < doors; i++) {
      if (i) stroke([at((width * i) / doors, plinth), at((width * i) / doors, z1)])
      const edge = (width * (i + (i % 2 ? 0.1 : doors === 1 ? 0.9 : 0.9))) / doors
      if (item.kind === 'wall') pull(edge, edge, z0 + 60, z0 + 200)
      else if (item.kind === 'larder') pull(edge, edge, z0 + 950, z0 + 1200)
      else pull(edge, edge, z1 - 200, z1 - 60)
    }
  }
}

/** One wall seen straight on from inside the room, with cabinet widths and heights. */
export function wallDrawing(scene: Scene, index: number, options: { sheet?: keyof typeof SHEETS } = {}): Drawing {
  const { room, items, market } = scene
  const look = SHEETS[options.sheet ?? 'paper']
  const palette = colours(scene.finish)
  const spec = catalogue(market)
  const w = walls(room)[index]!
  const unit = Math.max(w.length, room.height * 1.3) / 100
  const shapes: Shape[] = []
  const at = (s: number, h: number): Point => ({ x: s, y: -h })
  const box = (s0: number, s1: number, h0: number, h1: number, fill: string | undefined, stroke?: string, sw = 5, more: Partial<Extract<Shape, { t: 'poly' }>> = {}) =>
    shapes.push({ t: 'poly', pts: [at(s0, h0), at(s1, h0), at(s1, h1), at(s0, h1)], fill, stroke, sw, ...more })

  box(0, w.length, 0, room.height, '#ece7dc', look.ink, unit * 0.3)
  const here = items.filter((i) => i.wall === index)
  for (const i of here) if (spec[i.kind].worktop) box(i.offset, i.offset + i.width, spec.base.height, spec.wall.z, palette.splashback, palette.splashback, 4, { slot: 'splashback' })
  for (const o of openingsOn(room, index)) {
    const picked = scene.selected === o.id
    const line = picked ? CLAY : INK
    const [s0, s1, z0, z1] = [o.offset, o.offset + o.width, o.sill, o.sill + o.height]
    box(s0, s1, z0, z1, o.kind === 'window' ? '#dfe8e6' : o.kind === 'door' ? '#f6f2e8' : look.floor, line, picked ? 16 : 5, { id: o.id })
    if (o.kind === 'window') shapes.push({ t: 'poly', pts: [at((s0 + s1) / 2, z0), at((s0 + s1) / 2, z1)], open: true, stroke: INK, sw: 5 })
    if (o.kind === 'door') {
      const { lining, length } = doorLeaf(w, o)
      const from = (u: number) => (o.hinge === 'right' ? s1 - lining - u : s0 + lining + u)
      box(from(0), from(length), 8, z1 - lining, '#e4d8c3', line, 5, { id: o.id })
      // By custom the dashed lines meet at the hinge side.
      shapes.push({ t: 'poly', pts: [at(from(length), 8), at(from(0), (z1 - lining) / 2), at(from(length), z1 - lining)], open: true, stroke: SOFT, sw: 5, dash: '40 30' })
      hardware(shapes, o.handle ?? 'lever', length, (u, z) => at(from(u), z))
    }
  }
  for (const item of [...here].sort((a, b) => spec[a.kind].z - spec[b.kind].z)) {
    const { z, height, worktop } = specOf(market, item)
    const chosen = item.id === scene.selected
    const [s0, s1, top] = [item.offset, item.offset + item.width, z + height]
    const slab = worktop ? 40 : 0
    const { body, slot } = bodyOf(item.kind, market, palette)
    const line = chosen ? CLAY : contrast(body)
    const sw = chosen ? 16 : 5
    box(s0, s1, z, top - slab, body, line, sw, { id: item.id, slot: slot ?? undefined })
    if (slab) box(s0, s1, top - slab, top, palette.worktop, line, sw, { id: item.id, slot: 'worktop' })
    fronts(shapes, palette.handle(body), item, item.width, z, top - slab, (s, h) => at(s0 + s, h), line)
  }
  // Cabinets on the next walls reach into the corners. Seen end on, they are outlines.
  for (const item of items) {
    if (item.wall === null || item.wall === index) continue
    const f = footprint(room, market, item)
    const along = f.corners.map((p) => (p.x - w.a.x) * w.d.x + (p.y - w.a.y) * w.d.y)
    const out = Math.min(...f.corners.map((p) => (p.x - w.a.x) * w.n.x + (p.y - w.a.y) * w.n.y))
    const [s0, s1] = [Math.max(0, Math.min(...along)), Math.min(w.length, Math.max(...along))]
    if (out > 50 || out < -50 || s1 - s0 < 20) continue
    box(s0, s1, f.spec.z, f.spec.z + f.spec.height, undefined, SOFT, unit * 0.3, { dash: `${unit} ${unit * 0.8}` })
  }

  for (const other of walls(room)) {
    if (!other.partition || other.partition === w.partition || hostOf(room, other.index) !== other.index) continue
    const pts = slab(other).map((p) => ({ s: (p.x - w.a.x) * w.d.x + (p.y - w.a.y) * w.d.y, t: (p.x - w.a.x) * w.n.x + (p.y - w.a.y) * w.n.y }))
    if (Math.min(...pts.map((p) => p.t)) > 50 || Math.max(...pts.map((p) => p.t)) < 0) continue
    const end = pts.sort((p, q) => p.t - q.t).slice(0, 2).map((p) => p.s)
    box(Math.min(...end), Math.max(...end), 0, room.height, '#c9c3b5', look.ink, unit * 0.3, { id: other.partition })
  }

  const rule = { t: 'poly' as const, open: true, stroke: look.soft, sw: unit * 0.22 }
  const size = unit * 2.7
  const across = (s0: number, s1: number, y: number, text: string, bold = false) => {
    shapes.push({ ...rule, pts: [{ x: s0, y }, { x: s1, y }] })
    for (const x of [s0, s1]) shapes.push({ ...rule, pts: [{ x, y: y - unit }, { x, y: y + unit }] })
    if (text.length * size * 0.6 < s1 - s0) shapes.push({ t: 'text', x: (s0 + s1) / 2, y: y + unit * 2.4, size, text, fill: look.ink, bold })
  }
  const runs = (upper: boolean) => here.filter((i) => (spec[i.kind].group === 'Wall') === upper)
  for (const i of runs(true)) across(i.offset, i.offset + i.width, -room.height - unit * 5, formatWidth(i.width, market).replace(' mm', ''))
  for (const i of runs(false)) across(i.offset, i.offset + i.width, unit * 2.5, formatWidth(i.width, market).replace(' mm', ''))
  across(0, w.length, unit * 8, `${wallName(index, room)}  ${formatLength(w.length, market)}`, true)
  const levels = [0, ...(runs(false).some((i) => spec[i.kind].worktop) ? [spec.base.height] : []), ...(runs(true).length ? [spec.wall.z, spec.wall.z + Math.max(...runs(true).map((i) => specOf(market, i).height + specOf(market, i).z)) - spec.wall.z] : []), room.height]
  const x = w.length + unit * 2.5
  levels.forEach((h, i) => {
    shapes.push({ ...rule, pts: [{ x: x - unit, y: -h }, { x: x + unit, y: -h }] })
    if (!i) return
    const from = levels[i - 1]!
    const text = formatLength(h - from, market).replace(' mm', '')
    shapes.push({ ...rule, pts: [{ x, y: -from }, { x, y: -h }] })
    if (text.length * size * 0.6 < h - from) shapes.push({ t: 'text', x: x + unit * 2.6, y: -(from + h) / 2, size, text, fill: look.ink, rotate: -90 })
  })
  const pad = unit * 3
  return { shapes, box: { x: -pad, y: -room.height - unit * 8, width: w.length + pad + unit * 8, height: room.height + unit * 21 } }
}

/** Walls worth drawing, fullest first. An empty kitchen still shows its first solid wall. */
export function wallsToShow({ room, items }: Pick<Scene, 'room' | 'items'>): number[] {
  const solid = walls(room).filter((w) => !w.open).map((w) => w.index)
  const filled = solid.filter((index) => items.some((i) => i.wall === index) || (index >= room.corners.length && openingsOn(room, index).length > 0 && hostOf(room, index) === index))
  return filled.length ? filled : solid.slice(0, 1)
}

/** What a tap on the 3D picture lands on: the front-most cabinet and the part of it, a splashback, an opening or a wall. */
export function hit({ shapes }: Drawing, p: Point): { id?: string; slot?: Slot } | null {
  for (let i = shapes.length - 1; i >= 0; i--) {
    const s = shapes[i]!
    // Lines, handles, sinks and rings on top of a face have no part of their own: look through them.
    if (s.t !== 'poly' || (!s.fill && !s.touch) || s.open || !insideOutline(s.pts, p, 0) || s.holes?.some((h) => insideOutline(h, p, 0))) continue
    if (s.touch) return { id: s.id }
    if (s.slot) return { id: s.id, slot: s.slot }
    if (s.id) return { id: s.id, slot: shapes.slice(0, i).reverse().find((o): o is Extract<Shape, { t: 'poly' }> => o.t === 'poly' && o.id === s.id && !!o.slot && insideOutline(o.pts, p, 0))?.slot }
    return null
  }
  return null
}

/** The corner view that shows the most cabinets, so the first 3D picture is not of their backs. */
export function bestTurn({ room, items }: Scene) {
  const sides = walls(room)
  const seen = (turn: number) => {
    const a = (turn * Math.PI) / 180
    return items.reduce((sum, i) => sum + (i.wall === null ? 0 : i.width * Math.max(0, sides[i.wall]!.n.x * Math.sin(a) + sides[i.wall]!.n.y * Math.cos(a))), 0)
  }
  return [35, 125, 215, 305].reduce((best, turn) => (seen(turn) > seen(best) + 1 || (Math.abs(seen(turn) - seen(best)) <= 1 && insideSeen(room, turn) > insideSeen(room, best) + 0.01) ? turn : best))
}

/** Painter's order from true separation between shapes, not centre distance, so long runs sort correctly. */
export function backToFront<T extends Pick<Solid, 'plan' | 'z0' | 'z1'>>(solids: T[], viewer: Point, onCycle?: () => void): T[] {
  // 1 when a must be drawn before b. Two separating directions that disagree mean neither can hide the other.
  const behind = (a: T, b: T): number => {
    let first = a.z1 <= b.z0 + 2
    let last = b.z1 <= a.z0 + 2
    for (const shape of [a.plan, b.plan]) {
      for (let i = 0; i < shape.length; i++) {
        const p = shape[i]!
        const q = shape[(i + 1) % shape.length]!
        const l = Math.hypot(q.x - p.x, q.y - p.y)
        const axis = { x: -(q.y - p.y) / l, y: (q.x - p.x) / l }
        const lean = axis.x * viewer.x + axis.y * viewer.y
        if (Math.abs(lean) < 0.01) continue
        const span = (pts: Point[]) => {
          const v = pts.map((c) => c.x * axis.x + c.y * axis.y)
          return [Math.min(...v), Math.max(...v)] as const
        }
        const [a0, a1] = span(a.plan)
        const [b0, b1] = span(b.plan)
        const low = a1 <= b0 + 2
        const high = b1 <= a0 + 2
        if (lean > 0 ? low : high) first = true
        if (lean > 0 ? high : low) last = true
      }
    }
    return first === last ? 0 : first ? 1 : -1
  }
  const left = [...solids]
  const out: T[] = []
  while (left.length) {
    const next = left.findIndex((s) => left.every((o) => o === s || behind(o, s) <= 0))
    if (next < 0) onCycle?.()
    out.push(...left.splice(Math.max(0, next), 1))
  }
  return out
}

function shade(hex: string, k: number) {
  const parts = [1, 3, 5].map((i) => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * k))))
  return `#${parts.map((v) => v.toString(16).padStart(2, '0')).join('')}`
}
function contrast(hex: string) {
  const light = luminance(hex)
  return light > 110 ? shade(hex, 0.62) : light > 25 ? shade(hex, 1.9) : '#6b6f6a'
}
export function luminance(hex: string) {
  return [1, 3, 5].reduce((sum, i, n) => sum + parseInt(hex.slice(i, i + 2), 16) * [0.3, 0.59, 0.11][n]!, 0)
}

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const n = (v: number) => String(Math.round(v * 10) / 10)

/** A shape and its holes as one path, to fill by the even-odd rule. */
export const outlinePath = (s: Poly, n: (v: number) => string = (v) => v.toFixed(1)) => [s.pts, ...(s.holes ?? [])].map((pts) => `M${pts.map((p) => `${n(p.x)} ${n(p.y)}`).join('L')}Z`).join('')

export function toSvg({ shapes, box }: Drawing): string {
  const body = shapes.filter((s) => s.t === 'text' || !s.touch).map((s) => {
    if (s.t === 'text') return `<text x="${n(s.x)}" y="${n(s.y)}" font-size="${n(s.size)}" fill="${s.fill}" text-anchor="middle" dy="0.35em" font-family="Helvetica, Arial, sans-serif"${s.bold ? ' font-weight="600"' : ''}${s.rotate ? ` transform="rotate(${n(s.rotate)} ${n(s.x)} ${n(s.y)})"` : ''}>${escape(s.text)}</text>`
    const pts = s.pts.map((p) => `${n(p.x)},${n(p.y)}`).join(' ')
    const faint = s.opacity === undefined ? '' : ` opacity="${s.opacity}"`
    if (s.holes?.length) return `<path d="${outlinePath(s, n)}" fill-rule="evenodd" fill="${s.fill ?? 'none'}"${s.stroke ? ` stroke="${s.stroke}" stroke-width="${n(s.sw ?? 5)}"` : ''}${faint}/>`
    return `<${s.open ? 'polyline' : 'polygon'} points="${pts}" fill="${s.open ? 'none' : (s.fill ?? 'none')}"${s.stroke ? ` stroke="${s.stroke}" stroke-width="${n(s.sw ?? 5)}" stroke-linejoin="round"` : ''}${s.dash ? ` stroke-dasharray="${s.dash}"` : ''}${faint}/>`
  })
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${n(box.x)} ${n(box.y)} ${n(box.width)} ${n(box.height)}">${body.join('')}</svg>`
}

/** The document attached to a quote request. */
export function quoteHtml(scene: Scene, title: string, text: string) {
  const clean = { ...scene, selected: null }
  return `<!doctype html><html><head><meta charset="utf-8"><title>${escape(title)}</title><style>
@page{margin:16mm}body{font:11px/1.5 Helvetica,Arial,sans-serif;color:#1c2a1d;margin:0}h1{font:400 28px Georgia,serif;text-transform:uppercase;margin:0 0 12px}
.d{display:flex;gap:12px}.d svg{width:50%;max-height:330px}.w{display:flex;flex-wrap:wrap;gap:12px;margin-top:12px}.w svg{width:calc(50% - 6px);max-height:260px;break-inside:avoid}pre{white-space:pre-wrap;font:inherit;margin:16px 0 0}</style></head><body>
<h1>${escape(title)}</h1><div class="d">${toSvg(planDrawing(clean))}${toSvg(spaceDrawing(clean, bestTurn(clean), 32))}</div><div class="w">${wallsToShow(clean).map((w) => toSvg(wallDrawing(clean, w))).join('')}</div><pre>${escape(text)}</pre></body></html>`
}
