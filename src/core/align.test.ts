import { describe, expect, it } from 'vitest'
import { alignments } from './align'
import { hit, spaceDrawing } from './drawing'
import { dims, direction, drag, drawWall, find, grab, nudge, resize, setDim, type Plan } from './edit'
import { footprint, problem, type Item } from './layout'
import { materials, presetFinish } from './materials'
import { schedule } from './quote'
import { addOpening, shapeRoom, walls, type Room } from './room'
import { fromCode, toCode } from './share'
import { planLens, spaceLens } from './view'

const box = shapeRoom('rectangle', 5000, 4400)
const unit = (id: string, kind: Item['kind'], wall: number | null, offset: number, width = 600, more: Partial<Item> = {}): Item => ({ id, kind, width, wall, offset, x: 0, y: 0, turned: false, ...more })
const VIEWS = { plan: planLens, '3D': spaceLens(35, 32) }
const finish = presetFinish('forest-oak')
const text = (plan: Plan, id: string) => alignments(plan, 'NG', id).map((l) => l.text)

describe('lining things up', () => {
  it.each(Object.entries(VIEWS))('pulls a cabinet against its neighbour and says what meets, in %s', (_, lens) => {
    const plan: Plan = { room: box, items: [unit('sink', 'sink', 0, 1030, 800), unit('b', 'base', 0, 3000)] }
    const f = footprint(box, 'NG', plan.items[1]!)
    const spot = (s: number) => lens.project({ x: s + 300, y: f.centre.y }, f.spec.z + f.spec.height / 2)
    const next = drag(grab(plan, 'NG', 'b', lens, spot(3000))!, 'NG', lens, spot(1860))
    expect(next.items[1]!.offset).toBe(1830)
    expect(text(next, 'b')).toEqual(['Side meets the sink cabinet', 'Front in line with the sink cabinet', 'Back on Wall A'])
    // An arrow key still moves it by one plain step.
    expect(nudge(next, 'NG', 'b', planLens, 'right', 10).items[1]!.offset).toBe(1840)
  })
  it('names a cabinet it meets round a corner', () => {
    const plan: Plan = { room: box, items: [unit('sink', 'sink', 0, 4200, 800), unit('b', 'base', 1, 600)] }
    expect(text(plan, 'b')).toEqual(['Side meets the sink cabinet', 'Back on Wall B'])
  })
  it('does not call a deeper cabinet in line', () => {
    const plan: Plan = { room: box, items: [unit('a', 'base', 0, 1000, 600, { depth: 700 }), unit('b', 'base', 0, 1600)] }
    expect(text(plan, 'b')).toEqual(['Side meets the base cabinet', 'Back on Wall A'])
  })
  it.each(Object.entries(VIEWS))('centres a window on the sink in %s', (_, lens) => {
    const room = addOpening(box, 0, 'window', { width: 1000, height: 1100, sill: 1050 })!
    const plan: Plan = { room, items: [unit('sink', 'sink', 0, 1030, 800)] }
    const id = room.openings[0]!.id
    const spot = (s: number) => lens.project({ x: s, y: 0 }, 1500)
    const next = drag(grab(plan, 'NG', id, lens, spot(2500))!, 'NG', lens, spot(1455))
    expect(next.room.openings[0]!.offset).toBe(930)
    expect(text(next, id)[0]).toBe('Centred on the sink cabinet')
  })
  it('lines an island up with the run and gives the aisle beside it', () => {
    const plan: Plan = { room: box, items: [unit('sink', 'sink', 0, 1030, 800), unit('i', 'island', null, 0, 1500, { x: 3000, y: 2500 })] }
    const next = drag(grab(plan, 'NG', 'i', planLens, { x: 3000, y: 2500 })!, 'NG', planLens, { x: 1800, y: 2205 })
    expect(next.items[1]).toMatchObject({ x: 1780, y: 2200 })
    expect(text(next, 'i')).toEqual(['Edge lines up with the sink cabinet'])
    const aisle = dims(next, 'NG', 'i', planLens).find((d) => d.ref === 'Sink cabinet')!
    expect(aisle.size).toBe(2200 - 450 - 600)
    const set = setDim(next, 'NG', 'i', spaceLens(35, 32), aisle.key, 1000) as Plan
    expect(set.items[1]).toMatchObject({ x: 1780, y: 2050 })
  })
})

describe('measuring from a chosen reference', () => {
  const room = addOpening(box, 0, 'window', { width: 1000, height: 1100, sill: 1050 })!
  const plan: Plan = { room, items: [unit('hob', 'hob', 0, 500)] }
  const id = room.openings[0]!.id
  it.each(Object.entries(VIEWS))('sets the exact distance from a cabinet, to the edge or the middle, in %s', (_, lens) => {
    const [left] = dims(plan, 'NG', id, lens)
    expect(left).toMatchObject({ ref: 'Left end of Wall A', size: 2000, chosen: 'end' })
    expect(left!.options!.map((o) => o.name)).toEqual(['Left end of Wall A', 'Hob + oven'])
    for (const centre of [false, true]) {
      const choices = { left: { ref: 'hob', centre } }
      const next = setDim(plan, 'NG', id, lens, 'left', 700, choices) as Plan
      expect(next.room.openings[0]!.offset).toBe(1100 + 700 - (centre ? 500 : 0))
      expect(dims(next, 'NG', id, lens, choices)[0]).toMatchObject({ ref: 'Hob + oven', size: 700, centre })
    }
    expect(setDim(plan, 'NG', id, lens, 'left', 5000, { left: { ref: 'hob' } })).toBe('Use 0 mm to 2900 mm. Any more and the window runs past the right end of Wall A.')
    expect(setDim(plan, 'NG', id, lens, 'left', 200, { left: { centre: true } })).toBe('Use 500 mm to 4500 mm. Any less and the window runs past the left end of Wall A.')
  })
  it('names a neighbouring opening it would overlap', () => {
    const two = addOpening(room, 0, 'door', { width: 900, height: 2100, sill: 0 })!
    const door = two.openings[1]!
    const key = door.offset > two.openings[0]!.offset ? 'right' : 'left'
    expect(setDim({ room: two, items: [] }, 'NG', door.id, planLens, key, 4000)).toMatch(/overlaps the window\.$/)
  })
})

describe('walls at an angle', () => {
  const drawn = drawWall({ room: box, items: [] }, 'NG', { x: 1000, y: 0 }, { x: 3000, y: 2000 })
  it('says which way they run', () => {
    expect([drawn.reason, drawn.joins[0]]).toEqual([null, 'Wall A'])
    const run = (x: number, y: number) => {
      const d = drawWall({ room: box, items: [] }, 'NG', { x: 1000, y: 0 }, { x, y })
      const it = find(d.plan, d.id)
      return it?.type === 'partition' ? direction(d.plan.room, it.partition) : null
    }
    expect([run(3000, 2000), run(1000, 2000)]).toEqual(['45° to Wall A', 'square to Wall A'])
  })
  it.each(Object.entries(VIEWS))('keep openings sliding along them in %s', (_, lens) => {
    const room = addOpening(drawn.plan.room, 4, 'opening', { width: 800, height: 2100, sill: 0 })!
    const w = walls(room)[4]!
    const o = room.openings[0]!
    const spot = (s: number, off = 0) => lens.project({ x: w.a.x + w.d.x * s + w.n.x * off, y: w.a.y + w.d.y * s + w.n.y * off }, lens === planLens ? 0 : 1000)
    const held = grab({ room, items: [] }, 'NG', o.id, lens, spot(o.offset + 100))!
    const next = drag(held, 'NG', lens, spot(o.offset + 400, lens === planLens ? 500 : 0)).room.openings[0]!
    expect(next).toEqual({ ...o, offset: next.offset })
    expect(Math.abs(next.offset - o.offset - 300)).toBeLessThanOrEqual(5)
  })
})

it('cuts the wall where the opening is now, and closes the old place', () => {
  const start = addOpening(box, 0, 'opening', { width: 800, height: 2100, sill: 0 })!
  const id = start.openings[0]!.id
  const on = (room: Room, s: number) => hit(spaceDrawing({ room, items: [], market: 'NG', finish }, 35, 32), spaceLens(35, 32).project({ x: s, y: 0 }, 1000))?.id
  const moved = setDim({ room: start, items: [] }, 'NG', id, planLens, 'left', 300) as Plan
  expect([on(start, 2500), on(moved.room, 2500), on(moved.room, 700)]).toEqual([id, 'side-0', id])
  const wide = resize(moved.room, id, { width: 1500 })!
  expect([on(moved.room, 1500), on(wide, 1500)]).toEqual(['side-0', id])
})

it('keeps a cabinet’s own depth and height in the drawing, quote and link', () => {
  const items = [unit('a', 'larder', 0, 0, 600, { depth: 500, height: 2300 }), unit('b', 'larder', 0, 600), unit('i', 'island', null, 0, 1500, { x: 2500, y: 2600, depth: 1100 })]
  const design = { id: 'd', name: 'K', market: 'NG' as const, room: box, items, finish, notes: '', updated: '' }
  expect(footprint(box, 'NG', items[0]!)).toMatchObject({ depth: 500, spec: { height: 2300 } })
  expect(schedule(design).map((r) => r.size)).toEqual(['500 mm deep, 2300 mm high', undefined, '1100 mm deep'])
  expect(materials(design).boards).not.toEqual(materials({ ...design, items: items.map(({ depth: _, height: __, ...i }) => i) }).boards)
  const strip = (list: Item[]) => list.map(({ id: _, ...i }) => i)
  expect(strip(fromCode(toCode(design))!.items)).toEqual(strip(items))
  expect(fromCode(toCode({ ...design, items: [{ ...items[0]!, height: 9000 }] }))).toBeNull()
  expect(fromCode(toCode({ ...design, items: [unit('d', 'dishwasher', 0, 0, 600, { depth: 500 })] }))).toBeNull()
  expect(problem({ ...box, height: 2200 }, 'NG', items[0]!, [])).toBe('It is taller than the room.')
})
