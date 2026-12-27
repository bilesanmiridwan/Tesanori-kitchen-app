import { addItem, suggest, type Item } from './layout'
import { presetFinish, type Finish } from './materials'
import { addOpening, areas, shapeRoom, type Room, type Shape } from './room'
import type { Market } from './units'

/** A furnished room to start from. The customer changes the walls to match their own. */
export interface Starter {
  key: string
  name: string
  room: Room
  items: Item[]
  finish: Finish
  floor: number
  island: boolean
}

interface Plan {
  key: string
  name: string
  shape: Shape
  size: [number, number]
  /** Wall, width and distance along the wall. */
  window?: [number, number]
  door?: [number, number]
  open?: number[]
  island?: boolean
  preset: string
}
const PLANS: Plan[] = [
  { key: 'open-plan', name: 'Open plan with island', shape: 'rectangle', size: [5400, 4200], window: [0, 1800], open: [2], island: true, preset: 'forest-oak' },
  { key: 'compact', name: 'Compact corner', shape: 'rectangle', size: [3000, 2700], window: [0, 1000], door: [2, 800], preset: 'coastal-linen' },
  { key: 'family', name: 'Family kitchen', shape: 'rectangle', size: [5000, 4400], window: [0, 1600], door: [2, 900], island: true, preset: 'warm-minimal' },
  { key: 'one-wall', name: 'One wall', shape: 'rectangle', size: [4600, 2600], open: [1, 2, 3], preset: 'ink-brass' },
  { key: 'l-room', name: 'L-shaped room', shape: 'l', size: [5200, 4400], window: [0, 1500], door: [4, 900], preset: 'clay-limewash' },
  { key: 'long', name: 'Long and narrow', shape: 'rectangle', size: [2700, 4600], window: [0, 1000], door: [2, 900], preset: 'lagos-terrazzo' },
]

const made: Partial<Record<Market, Starter[]>> = {}

/** Built once for each market, since cabinet sizes differ. */
export function starters(market: Market): Starter[] {
  return (made[market] ??= PLANS.map((p) => {
    let room: Room = { ...shapeRoom(p.shape, ...p.size), openSides: p.open ?? [], source: 'sample' }
    if (p.window) room = addOpening(room, p.window[0], 'window', { width: p.window[1], height: 1100, sill: 1100 }) ?? room
    if (p.door) room = addOpening(room, p.door[0], 'door', { width: p.door[1], height: 2100, sill: 0 }) ?? room
    const items = suggest(room, market)
    const island = p.island ? addItem(room, market, items, 'island') : null
    if (island) items.push(island)
    return { key: p.key, name: p.name, room, items, finish: presetFinish(p.preset), floor: areas(room).floor, island: island !== null }
  }))
}
