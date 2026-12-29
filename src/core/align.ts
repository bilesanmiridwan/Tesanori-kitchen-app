import { footprint, gaps, lineUps, marks, type Item } from './layout'
import { hostOf, OPENING_NAMES, wallName, walls, type Point, type Room } from './room'
import type { Market } from './units'

/** Something that lines up while it is being placed: what, in words, and the line to draw at height `z`. */
export interface Align {
  text: string
  a: Point
  b: Point
  z: number
}
const same = (a: number, b: number) => Math.abs(a - b) <= 1.5

/** What a cabinet, island, door, window or opening is lined up with where it stands now. The most useful come first. */
export function alignments({ room, items }: { room: Room; items: Item[] }, market: Market, id: string): Align[] {
  const item = items.find((i) => i.id === id)
  const o = room.openings.find((x) => x.id === id)
  if (item?.wall === null) {
    const f = footprint(room, market, item)
    return lineUps(room, market, items, item).map(({ axis, at, name, middle, from, to }) => ({
      text: middle ? `Centred on the ${name}` : `Edge lines up with the ${name}`,
      a: axis === 'x' ? { x: at, y: from } : { x: from, y: at }, b: axis === 'x' ? { x: at, y: to } : { x: to, y: at }, z: f.spec.height,
    }))
  }
  const index = item ? item.wall! : o?.wall
  const w = index === undefined ? undefined : walls(room)[index]
  if (!w) return []
  const at = (s: number, t: number): Point => ({ x: w.a.x + w.d.x * s + w.n.x * t, y: w.a.y + w.d.y * s + w.n.y * t })
  const [s0, s1] = item ? [item.offset, item.offset + item.width] : [o!.offset, o!.offset + o!.width]
  const f = item && footprint(room, market, item)
  const near = marks(room, market, items, w.index, id)
  const reach = f ? f.depth : 650
  const z = f ? f.spec.z + f.spec.height : o!.sill
  const out: Align[] = []
  const touching = item ? gaps(room, market, items, item).filter((x) => x.size <= 1) : []
  for (const [s, side] of [[s0, 'left'], [s1, 'right']] as const) {
    const hit = near.find((m) => !m.middle && same(m.s, s))
    // Round a corner, what it meets stands on another wall.
    const round = touching.find((x) => x.side === side)
    if (round && (!hit || hit.opening)) {
      out.push({ text: `Side meets ${/^Wall [A-Z]/.test(round.ref) ? round.ref : `the ${round.ref.toLowerCase()}`}`, a: at(s, 0), b: at(s, reach), z })
      continue
    }
    if (!hit) continue
    const g = hit.item && footprint(room, market, hit.item)
    const beside = f && (!g || (g.spec.z < f.spec.z + f.spec.height && f.spec.z < g.spec.z + g.spec.height)) && !hit.opening
    out.push({ text: beside ? `Side meets the ${hit.name}` : `Side lines up with the ${hit.name}`, a: at(s, 0), b: at(s, reach), z })
  }
  const middle = near.find((m) => m.middle && same(m.s, (s0 + s1) / 2))
  if (middle) out.push({ text: `Centred on the ${middle.name}`, a: at(middle.s, 0), b: at(middle.s, reach + 150), z })
  if (f) {
    // The nearest cabinet of the same run whose front is level with this one.
    const run = items.filter((i) => i.id !== id && i.wall === w.index).map((i) => footprint(room, market, i)).filter((g) => g.spec.group === f.spec.group && g.depth === f.depth)
      .sort((a, b) => Math.abs(a.item.offset - s0) - Math.abs(b.item.offset - s0))[0]
    if (run) out.push({ text: `Front in line with the ${run.spec.name.toLowerCase()}`, a: at(Math.min(s0, run.item.offset), f.depth), b: at(Math.max(s1, run.item.offset + run.width), f.depth), z })
    out.push({ text: `Back on ${wallName(w.index, room)}`, a: at(s0, 0), b: at(s1, 0), z })
  } else if (o) out.push({ text: `${OPENING_NAMES[o.kind]} on ${wallName(hostOf(room, w.index), room)}`, a: at(0, 0), b: at(w.length, 0), z: 0 })
  return out
}
