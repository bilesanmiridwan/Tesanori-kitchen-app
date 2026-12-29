import { catalogue, type ItemKind } from './catalog'
import { footprint, gaps, problem, type Item } from './layout'
import { decor, SLOT_KEYS, type Finish, type Slot } from './materials'
import { bounds, insideOutline, shapeRoom, wallName, walls, type Point, type Room } from './room'
import { formatLength, formatWidth, type Market } from './units'

/** Shapes the app draws with react-native-svg and the quote PDF prints as plain SVG. */
export type Shape =
  | { t: 'poly'; pts: Point[]; fill?: string; stroke?: string; sw?: number; dash?: string; open?: boolean; opacity?: number; id?: string; slot?: Slot }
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
  selected?: string | null
  selectedWall?: number | null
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
  if (kind === 'fridge' || kind === 'hood' || (kind === 'hob' && market === 'US')) return { body: '#b9bcb6', slot: null }
  const slot = kind === 'wall' ? 'upper' : kind === 'larder' ? 'tall' : kind === 'island' ? 'island' : 'lower'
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

  const sides = walls(room)
  for (const w of sides) {
    const at = (s: number, t: number): Point => ({ x: w.a.x + w.d.x * s + w.n.x * t, y: w.a.y + w.d.y * s + w.n.y * t })
    const on = scene.selectedWall === w.index
    const thick = 100
    // Wall ends run on to close outside corners; at an inside corner they already overlap.
    const turnsOut = (a: Point, b: Point) => a.x * b.y - a.y * b.x > 0
    const lead = turnsOut(sides[(w.index + sides.length - 1) % sides.length]!.d, w.d) ? thick : 0
    const tail = turnsOut(w.d, sides[(w.index + 1) % sides.length]!.d) ? thick : 0
    if (w.open) shapes.push({ t: 'poly', pts: [at(0, 0), at(w.length, 0)], open: true, stroke: look.soft, sw: unit * 0.6, dash: `${unit * 2} ${unit * 1.5}` })
    else {
      let from = -lead
      const holes = room.openings.filter((o) => o.wall === w.index).sort((a, b) => a.offset - b.offset)
      const solid = (a: number, b: number) => b > a && shapes.push({ t: 'poly', pts: [at(a, -thick), at(b, -thick), at(b, 0), at(a, 0)], fill: on ? look.mark : look.ink })
      for (const o of holes) {
        solid(from, o.offset)
        from = o.offset + o.width
        if (o.kind === 'window') {
          shapes.push({ t: 'poly', pts: [at(o.offset, -thick), at(from, -thick), at(from, 0), at(o.offset, 0)], fill: look.glass, stroke: look.ink, sw: unit * 0.25 })
          shapes.push({ t: 'poly', pts: [at(o.offset, -thick / 2), at(from, -thick / 2)], open: true, stroke: look.ink, sw: unit * 0.25 })
        }
        if (o.kind === 'door') {
          const arc = Array.from({ length: 13 }, (_, i) => (i / 12) * (Math.PI / 2)).map((a) => at(o.offset + Math.cos(a) * o.width, Math.sin(a) * o.width))
          shapes.push({ t: 'poly', pts: [at(o.offset, 0), ...arc.reverse()], open: true, stroke: look.soft, sw: unit * 0.25 })
        }
      }
      solid(from, w.length + tail)
    }
    if (options.labels !== false) {
      const color = on ? look.mark : look.ink
      let angle = (Math.atan2(w.d.y, w.d.x) * 180) / Math.PI
      if (angle > 90.5 || angle < -89.5) angle += 180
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
      dimension(0, w.length, split ? 7.5 : 4.5, unit * 3.2, `${wallName(w.index).slice(5)}  ${formatLength(w.length, market)}`, true)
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
  const chosen = items.find((i) => i.id === scene.selected)
  if (chosen && options.labels !== false) for (const g of gaps(room, market, items, chosen)) {
    if (g.size < 20) continue
    const text = formatLength(g.size, market).replace(' mm', '')
    const size = unit * 2.9
    const [w, h] = [text.length * size * 0.3 + unit, size * 0.72]
    const c = { x: (g.from.x + g.to.x) / 2, y: (g.from.y + g.to.y) / 2 }
    shapes.push({ t: 'poly', pts: [g.from, g.to], open: true, stroke: look.mark, sw: unit * 0.45 })
    shapes.push({ t: 'poly', pts: [{ x: c.x - w, y: c.y - h }, { x: c.x + w, y: c.y - h }, { x: c.x + w, y: c.y + h }, { x: c.x - w, y: c.y + h }], fill: look.tag, stroke: look.mark, sw: unit * 0.3 })
    shapes.push({ t: 'text', ...c, size, text, fill: look.ink, bold: true })
  }
  const pad = options.labels === false ? unit * 4 : 100 + unit * 10
  return { shapes, box: { x: -pad, y: -pad, width: width + pad * 2, height: depth + pad * 2 } }
}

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
  const a = (turn * Math.PI) / 180
  const e = (tilt * Math.PI) / 180
  const [ca, sa, ce, se] = [Math.cos(a), Math.sin(a), Math.cos(e), Math.sin(e)]
  const toViewer = { x: sa, y: ca }
  const project = (p: Point, z: number): Point => ({ x: p.x * ca - p.y * sa, y: (p.x * sa + p.y * ca) * se - z * ce })
  const facing = (n: Point) => n.x * toViewer.x + n.y * toViewer.y
  const shapes: Shape[] = []
  const face = (pts: [Point, number][], fill: string, stroke = INK, sw = 5) => shapes.push({ t: 'poly', pts: pts.map(([p, z]) => project(p, z)), fill, stroke, sw })
  /** Marks the last face with the part of the kitchen it shows, so a tap can find it. */
  const tag = (slot: Slot) => {
    const last = shapes[shapes.length - 1]
    if (last?.t === 'poly') last.slot = slot
  }
  const solids: Solid[] = []
  const spec = catalogue(market)

  for (const w of walls(room)) {
    if (w.open || facing(w.n) <= 0.02) continue
    const at = (s: number, t = 0): Point => ({ x: w.a.x + w.d.x * s + w.n.x * t, y: w.a.y + w.d.y * s + w.n.y * t })
    const quad = (s0: number, s1: number, z0: number, z1: number, fill: string, stroke = SOFT) => face([[at(s0), z0], [at(s1), z0], [at(s1), z1], [at(s0), z1]], fill, stroke, 4)
    solids.push({
      plan: [at(0, -20), at(w.length, -20), at(w.length), at(0)], z0: 0, z1: room.height,
      draw: () => {
        quad(0, w.length, 0, room.height, shade('#ece7dc', 0.93 + 0.07 * Math.abs(w.d.x)))
        for (const i of items) if (i.wall === w.index && spec[i.kind].worktop) {
          quad(i.offset, i.offset + i.width, spec.base.height, spec.wall.z, palette.splashback, palette.splashback)
          tag('splashback')
        }
        for (const o of room.openings) if (o.wall === w.index) {
          quad(o.offset, o.offset + o.width, o.sill, o.sill + o.height, o.kind === 'window' ? '#dfe8e6' : o.kind === 'door' ? '#d8cfbd' : '#fbfaf6', INK)
          if (o.kind === 'window') quad(o.offset + o.width / 2, o.offset + o.width / 2, o.sill, o.sill + o.height, '#fff', INK)
        }
      },
    })
  }

  for (const item of items) {
    const f = footprint(room, market, item)
    const chosen = item.id === scene.selected
    const at = (s: number, t: number): Point => ({ x: f.origin.x + f.u.x * s + f.v.x * t, y: f.origin.y + f.u.y * s + f.v.y * t })
    const { z, height } = f.spec
    const top = z + height
    const slab = f.spec.worktop ? 40 : 0
    const { body, slot } = bodyOf(item.kind, market, palette)
    const line = chosen ? CLAY : contrast(body)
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
    if (s.id) for (const shape of shapes.slice(from)) if (shape.t === 'poly') shape.id = s.id
  }

  // Frame the full turning circle, so the view does not jump in size while it rotates.
  const { width, depth } = bounds(room.corners)
  const centre = project({ x: width / 2, y: depth / 2 }, 0)
  const reach = Math.hypot(width, depth) / 2 + 150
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
  for (const o of room.openings) if (o.wall === index) {
    box(o.offset, o.offset + o.width, o.sill, o.sill + o.height, o.kind === 'window' ? '#dfe8e6' : o.kind === 'door' ? '#d8cfbd' : '#fbfaf6', INK)
    if (o.kind === 'window') shapes.push({ t: 'poly', pts: [at(o.offset + o.width / 2, o.sill), at(o.offset + o.width / 2, o.sill + o.height)], open: true, stroke: INK, sw: 5 })
  }
  for (const item of [...here].sort((a, b) => spec[a.kind].z - spec[b.kind].z)) {
    const { z, height, worktop } = spec[item.kind]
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
  across(0, w.length, unit * 8, `${wallName(index)}  ${formatLength(w.length, market)}`, true)
  const levels = [0, ...(runs(false).some((i) => spec[i.kind].worktop) ? [spec.base.height] : []), ...(runs(true).length ? [spec.wall.z, spec.wall.z + spec.wall.height] : []), room.height]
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
  const filled = solid.filter((index) => items.some((i) => i.wall === index))
  return filled.length ? filled : solid.slice(0, 1)
}

/** What a tap on the 3D picture lands on: the front-most cabinet and the part of it, or a splashback. */
export function hit({ shapes }: Drawing, p: Point): { id?: string; slot?: Slot } | null {
  for (let i = shapes.length - 1; i >= 0; i--) {
    const s = shapes[i]!
    // Lines, handles, sinks and rings on top of a face have no part of their own: look through them.
    if (s.t !== 'poly' || !s.fill || s.open || !insideOutline(s.pts, p, 0)) continue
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
  return [35, 125, 215, 305].reduce((best, turn) => (seen(turn) > seen(best) + 1 ? turn : best))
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

export function toSvg({ shapes, box }: Drawing): string {
  const body = shapes.map((s) => {
    if (s.t === 'text') return `<text x="${n(s.x)}" y="${n(s.y)}" font-size="${n(s.size)}" fill="${s.fill}" text-anchor="middle" dy="0.35em" font-family="Helvetica, Arial, sans-serif"${s.bold ? ' font-weight="600"' : ''}${s.rotate ? ` transform="rotate(${n(s.rotate)} ${n(s.x)} ${n(s.y)})"` : ''}>${escape(s.text)}</text>`
    const pts = s.pts.map((p) => `${n(p.x)},${n(p.y)}`).join(' ')
    return `<${s.open ? 'polyline' : 'polygon'} points="${pts}" fill="${s.open ? 'none' : (s.fill ?? 'none')}"${s.stroke ? ` stroke="${s.stroke}" stroke-width="${n(s.sw ?? 5)}" stroke-linejoin="round"` : ''}${s.dash ? ` stroke-dasharray="${s.dash}"` : ''}/>`
  })
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${n(box.x)} ${n(box.y)} ${n(box.width)} ${n(box.height)}">${body.join('')}</svg>`
}

/** The document attached to a quote request. */
export function quoteHtml(scene: Scene, title: string, text: string) {
  const clean = { ...scene, selected: null, selectedWall: null }
  return `<!doctype html><html><head><meta charset="utf-8"><title>${escape(title)}</title><style>
@page{margin:16mm}body{font:11px/1.5 Helvetica,Arial,sans-serif;color:#1c2a1d;margin:0}h1{font:400 28px Georgia,serif;text-transform:uppercase;margin:0 0 12px}
.d{display:flex;gap:12px}.d svg{width:50%;max-height:330px}.w{display:flex;flex-wrap:wrap;gap:12px;margin-top:12px}.w svg{width:calc(50% - 6px);max-height:260px;break-inside:avoid}pre{white-space:pre-wrap;font:inherit;margin:16px 0 0}</style></head><body>
<h1>${escape(title)}</h1><div class="d">${toSvg(planDrawing(clean))}${toSvg(spaceDrawing(clean, bestTurn(clean), 32))}</div><div class="w">${wallsToShow(clean).map((w) => toSvg(wallDrawing(clean, w))).join('')}</div><pre>${escape(text)}</pre></body></html>`
}
