import { catalogue, type ItemKind } from './catalog'
import { addItem, checks, fill, pack, placeAt, placeNear, type Item } from './layout'
import { addOpening, shapeRoom, walls, type Room } from './room'
import type { Market } from './units'

export type LayoutKey = 'straight' | 'l' | 'u'
interface Template {
  key: LayoutKey
  name: string
  note: string
  /** Room size on its own, then with an island. */
  size: [number, number]
  roomy: [number, number]
  /** Walls with cabinets: A is 0, B is 1 and D is 3. */
  walls: number[]
}
export const LAYOUTS: Template[] = [
  { key: 'straight', name: 'Straight', note: 'Everything on one wall. Good for narrow or open rooms.', size: [4200, 2700], roomy: [4800, 4000], walls: [0] },
  { key: 'l', name: 'L-shaped', note: 'Two walls that meet. Leaves the rest of the room free.', size: [3900, 3300], roomy: [5000, 4400], walls: [0, 1] },
  { key: 'u', name: 'U-shaped', note: 'Three walls. The most worktop and storage.', size: [3900, 3600], roomy: [5400, 4800], walls: [3, 0, 1] },
]
export interface Layout extends Template {
  room: Room
  items: Item[]
  island: boolean
}

const made = new Map<string, Layout | null>()
/** A template as a real room with real cabinets, so every view of it, and the project it starts, are the same thing. Null when it has no version with an island. */
export function layout(market: Market, key: LayoutKey, island = false): Layout | null {
  const id = `${market} ${key} ${island}`
  if (!made.has(id)) made.set(id, build(market, LAYOUTS.find((l) => l.key === key)!, island))
  return made.get(id)!
}

/** Where a block of fixtures leaves the least waste beside it, close to where it is wanted. */
function snug(market: Market, from: number, to: number, block: number, near: number) {
  const widths = catalogue(market).base.widths.filter((w) => w <= 920)
  const waste = (length: number) => length - pack(widths, Math.max(0, Math.floor(length))).reduce((a, b) => a + b, 0)
  let best = { at: from, score: Infinity }
  for (let x = from; x <= to - block; x += 10) {
    const at = x - waste(x - from)
    const score = Math.abs(at - near) + 12 * waste(to - block - at)
    if (score < best.score) best = { at, score }
  }
  return best.at
}

function build(market: Market, plan: Template, island: boolean): Layout | null {
  const [width, depth] = island ? plan.roomy : plan.size
  let room: Room = { ...shapeRoom('rectangle', width, depth), source: 'sample' }
  // The window lights the sink on wall A. The door is opposite, clear of the cabinets.
  const middle = plan.key === 'straight' ? width * 0.36 : width / 2
  room = addOpening(room, 0, 'window', { width: 1200, height: 1100, sill: 1100 }) ?? room
  room = { ...room, openings: room.openings.map((o) => ({ ...o, offset: Math.round(middle - 600) })) }
  room = addOpening(room, 2, 'door', { width: 900, height: 2100, sill: 0 }) ?? room
  const items: Item[] = []
  const put = (item: Item | null) => {
    if (item) items.push(item)
    return item
  }
  const spec = catalogue(market)
  const wide = (kind: ItemKind) => spec[kind].widths[0]!
  /** A row of fixtures as near to `near` as it can be with standard cabinets filling the space on both sides. */
  const row = (kinds: ItemKind[], wall: number, from: number, to: number, near: number) => {
    let at = snug(market, from, to, kinds.reduce((sum, k) => sum + wide(k), 0), near)
    for (const kind of kinds) {
      if (!put(placeAt(room, market, items, kind, wall, at))) return false
      at += wide(kind)
    }
    return true
  }
  const full = walls(room)[0]!.length
  if (plan.key === 'straight') {
    put(placeNear(room, market, items, 'fridge', 0, full))
    if (!row(['dishwasher', 'sink', 'drawers', 'hob'], 0, 0, full - wide('fridge'), middle - wide('sink') / 2 - wide('dishwasher'))) return null
  } else {
    // The fridge stands at the open end. Cabinets on wall D, then those on wall A, take up the corners.
    put(placeNear(room, market, items, 'fridge', plan.key === 'u' ? 3 : 0, 0))
    const b = walls(room)[1]!.length
    const deep = spec.base.depth
    if (!row(['dishwasher', 'sink'], 0, plan.key === 'u' ? deep : wide('fridge'), full, middle - wide('sink') / 2 - wide('dishwasher'))) return null
    if (!row(['drawers', 'hob'], 1, deep, b, (plan.key === 'u' ? b / 2 - 300 : 1250) - wide('drawers'))) return null
  }
  // The window follows the sink.
  const sink = items.find((i) => i.kind === 'sink')!
  room = { ...room, openings: room.openings.map((o) => (o.kind === 'window' ? { ...o, offset: Math.round(sink.offset + sink.width / 2 - o.width / 2) } : o)) }
  const hob = items.find((i) => i.kind === 'hob')
  if (!hob) return null
  put(addItem(room, market, items, 'hood', hob.wall!))
  for (const index of plan.walls) for (const kind of ['base', 'wall'] as const) fill(room, market, items, walls(room)[index]!, kind)
  if (island && !put(addItem(room, market, items, 'island'))) return null
  return { ...plan, room, items, island }
}
/** What a layout still needs from the person, in the same words as the editor's own check. */
export const layoutNotes = (market: Market, l: Layout) => checks(l.room, market, l.items)
