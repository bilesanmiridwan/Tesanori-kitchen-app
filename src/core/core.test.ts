import { describe, expect, it } from 'vitest'
import { catalogue } from './catalog'
import { choice, decor, DECORS, decorPage, FAMILIES, familiesFor, familyLabel, fittings as fittingCodes, hingeFor, LIFTS, liftsFor, materials, pairs, presetFinish, PRESETS, search, shortList, SLOT_KEYS, slotDecors, sourceOf, upgradeFinish, withBoard, type Slot } from './materials'
import { backToFront, bestTurn, hit, planDrawing, quoteHtml, spaceDrawing, wallDrawing, wallsToShow } from './drawing'
import { addItem, blocksDoor, carryItems, checks, dragItem, duplicateItem, footprint, gaps, islandGap, pack, problem, setGap, suggest, tapeOut, type Design, type Item } from './layout'
import { find } from './edit'
import { contactErrors, quoteText, schedule } from './quote'
import { addOpening, areas, bounds, isValidOutline, moveWall, openingsOn, setWallLength, shapeRoom, updateOpening, walls } from './room'
import { SAMPLE_SCAN } from './sample'
import { roomFromScan, type RawScan } from './scan'
import { decisions, steps } from './progress'
import { fromCode, toCode } from './share'
import { starters } from './starters'
import { formatArea, formatLength, formatWidth, parseLength, type Market } from './units'

const MARKET: Market[] = ['NG', 'US']
const lengths = (room: Parameters<typeof walls>[0]) => walls(room).map((w) => Math.round(w.length))

describe('units', () => {
  it('formats both markets', () => {
    expect(formatLength(3600, 'NG')).toBe('3600 mm')
    expect(formatLength(3658, 'US')).toBe('12′ 0″')
    expect(formatLength(165, 'US')).toBe('6-1/2″')
    expect(formatWidth(610, 'US')).toBe('24″')
  })
  it.each([
    ['3600', 'NG', 3600], ['3.6 m', 'NG', 3600], ['3.6', 'NG', 3600], ['360cm', 'NG', 3600], ['3,600 mm', 'NG', 3600],
    [`12' 6"`, 'US', 3810], ['12ft 6in', 'US', 3810], ['12′ 6 1/2″', 'US', 3823], ['150', 'US', 3810], ['6 1/2', 'US', 165], ['12′ 6-1/2″', 'US', 3823], ['6-1/2', 'US', 165], ["12'", 'US', 3658],
    ['abc', 'NG', null], ['', 'US', null], ['1/0', 'US', null], ['-5', 'NG', null], ['0', 'NG', null],
  ] as const)('reads %s (%s)', (text, market, mm) => expect(parseLength(text, market)).toBe(mm))
  it('reads back what it prints to within 2 mm', () => {
    for (const market of MARKET) for (let mm = 305; mm < 9000; mm += 137) expect(Math.abs(parseLength(formatLength(mm, market), market)! - mm)).toBeLessThanOrEqual(2)
  })
})

describe('room', () => {
  it('builds closed outlines for every shape', () => {
    for (const shape of ['rectangle', 'l', 'u'] as const) expect(isValidOutline(shapeRoom(shape, 4600, 4000).corners)).toBe(true)
  })
  it('changes a wall and keeps the room square', () => {
    const room = shapeRoom('rectangle', 4000, 3000)
    for (const i of [0, 1, 2, 3]) {
      const next = setWallLength(room, i, 3500)!
      expect(lengths(next)).toEqual(i % 2 ? [4000, 3500, 4000, 3500] : [3500, 3000, 3500, 3000])
    }
  })
  it('refuses a change that breaks the room or strands a window', () => {
    const room = shapeRoom('l', 4600, 4000)
    expect(setWallLength(room, 0, 50)).toBeNull()
    const windowed = addOpening(shapeRoom('rectangle', 4000, 3000), 0, 'window', { width: 1800, height: 1000, sill: 1000 })!
    expect(setWallLength(windowed, 0, 2000)).toBeNull()
  })
  it('keeps openings apart and on their wall', () => {
    let room = shapeRoom('rectangle', 3000, 3000)
    room = addOpening(room, 0, 'door', { width: 900, height: 2100, sill: 0 })!
    room = addOpening(room, 0, 'window', { width: 900, height: 1000, sill: 1000 })!
    const [a, b] = room.openings
    expect(a!.offset + a!.width <= b!.offset || b!.offset + b!.width <= a!.offset).toBe(true)
    expect(addOpening(room, 0, 'window', { width: 1500, height: 1000, sill: 1000 })).toBeNull()
    expect(updateOpening(room, a!.id, { offset: 2900 })).toBeNull()
    expect(updateOpening(room, a!.id, { offset: b!.offset })).toBeNull()
  })
})

describe('scan', () => {
  const good = (raw: RawScan) => {
    const result = roomFromScan(raw)
    if (!result.ok) throw new Error(result.reason)
    return result
  }
  it('straightens a turned, untidy scan into the real room', () => {
    const { room } = good(SAMPLE_SCAN)
    expect(room.corners).toHaveLength(4)
    const { width, depth } = bounds(room.corners)
    expect(Math.abs(Math.max(width, depth) - 4200)).toBeLessThanOrEqual(30)
    expect(Math.abs(Math.min(width, depth) - 3400)).toBeLessThanOrEqual(30)
    expect(room.height).toBe(2700)
    expect(room.openSides).toEqual([])
  })
  it('puts the door and window on opposite walls at the right size and height', () => {
    const { room } = good(SAMPLE_SCAN)
    const door = room.openings.find((o) => o.kind === 'door')!
    const window = room.openings.find((o) => o.kind === 'window')!
    expect(Math.abs(door.wall - window.wall)).toBe(2)
    expect([door.width, window.width]).toEqual([900, 1400])
    expect(window.sill).toBe(1050)
    expect(Math.abs(window.offset - 1400)).toBeLessThanOrEqual(30)
  })
  it('keeps kitchen objects and drops furniture', () => {
    const { room } = good(SAMPLE_SCAN)
    expect(room.existing.map((e) => e.kind).sort()).toEqual(['Cabinet', 'Fridge', 'Hob', 'Sink'])
    const { width, depth } = bounds(room.corners)
    for (const e of room.existing) expect(e.x > 0 && e.x < width && e.y > 0 && e.y < depth).toBe(true)
  })
  it('does not mirror the room: the window is left-to-right as seen from inside', () => {
    // Facing the north wall, the fridge was scanned to the right of the sink.
    const { room } = good(SAMPLE_SCAN)
    const wall = walls(room)[room.openings.find((o) => o.kind === 'window')!.wall]!
    const along = (kind: string) => {
      const e = room.existing.find((x) => x.kind === kind)!
      return (e.x - wall.a.x) * wall.d.x + (e.y - wall.a.y) * wall.d.y
    }
    expect(along('Fridge')).toBeGreaterThan(along('Sink'))
  })
  it('marks a missing wall as an open side', () => {
    const { room, notes } = good({ ...SAMPLE_SCAN, walls: SAMPLE_SCAN.walls.filter((w) => w.id !== 'south'), doors: [] })
    expect(room.openSides).toHaveLength(1)
    expect(notes.join()).toMatch(/open side/)
  })
  it('handles an L-shaped room in any order and direction', () => {
    const l = shapeRoom('l', 4600, 4000)
    const raw: RawScan = {
      doors: [], windows: [], openings: [], objects: [],
      walls: walls(l).map((w, i) => ({ id: String(i), x: (w.a.x + w.b.x) / 2000, z: (w.a.y + w.b.y) / 2000, y: 0, dx: i % 2 ? -w.d.x : w.d.x, dz: i % 2 ? -w.d.y : w.d.y, width: w.length / 1000, height: 2.5 })).sort((a, b) => (Number(a.id) * 5) % 6 - (Number(b.id) * 5) % 6),
    }
    expect(lengths(good(raw).room).sort()).toEqual(lengths(l).sort())
  })
  it('explains a scan it cannot use', () => {
    const result = roomFromScan({ ...SAMPLE_SCAN, walls: SAMPLE_SCAN.walls.slice(0, 2) })
    expect(result.ok).toBe(false)
  })
})

describe('layout', () => {
  const room = shapeRoom('rectangle', 3600, 3000)
  const item = (patch: Partial<Item>): Item => ({ id: 'x', kind: 'base', width: 600, wall: 0, offset: 0, x: 0, y: 0, turned: false, ...patch })

  it('stops overlaps, corner clashes, blocked doors and covered windows', () => {
    expect(problem(room, 'NG', item({}), [item({ id: 'y', offset: 300 })])).toMatch(/overlaps/)
    expect(problem(room, 'NG', item({}), [item({ id: 'y', wall: 3, offset: 2400 })])).toMatch(/overlaps/)
    expect(problem(room, 'NG', item({}), [item({ id: 'y', offset: 600 })])).toBeNull()
    expect(problem(room, 'NG', item({}), [item({ id: 'y', kind: 'wall' })])).toBeNull()
    const doors = addOpening(room, 0, 'door', { width: 900, height: 2100, sill: 0 })!
    expect(problem(doors, 'NG', item({ offset: 1400 }), [])).toMatch(/door/)
    const windows = addOpening(room, 0, 'window', { width: 1200, height: 1100, sill: 1000 })!
    expect(problem(windows, 'NG', item({ offset: 1400 }), [])).toBeNull()
    expect(problem(windows, 'NG', item({ kind: 'wall', offset: 1400 }), [])).toMatch(/window/)
    expect(problem(windows, 'NG', item({ kind: 'larder', offset: 1400 }), [])).toMatch(/window/)
  })
  it('refuses items on an open side and returns null when a room is full', () => {
    expect(problem({ ...room, openSides: [0] }, 'NG', item({}), [])).toMatch(/no wall/)
    const items: Item[] = []
    for (let next = addItem(room, 'NG', items, 'larder'); next; next = addItem(room, 'NG', items, 'larder')) items.push(next)
    expect(items.length).toBeGreaterThan(10)
    expect(addItem(room, 'NG', items, 'larder')).toBeNull()
  })
  it('snaps a dragged cabinet flush to its neighbour and onto another wall', () => {
    const a = item({ id: 'a' })
    const b = item({ id: 'b', offset: 2000 })
    expect(dragItem(room, 'NG', [a, b], b, { x: 940, y: 300 }).offset).toBe(600)
    expect(dragItem(room, 'NG', [a, b], b, { x: 3500, y: 1500 }).wall).toBe(1)
  })
  it('keeps a full walkway around a new island, or adds none', () => {
    const big = shapeRoom('rectangle', 5500, 4500)
    const items = suggest(big, 'NG')
    const island = addItem(big, 'NG', items, 'island')!
    expect(islandGap(big, 'NG', island, items)).toBeGreaterThanOrEqual(1000)
    expect(addItem(shapeRoom('rectangle', 2400, 2400), 'NG', [], 'island')).toBeNull()
  })
  it('suggests a complete layout with nothing to fix, in every shape and market', () => {
    const scanned = roomFromScan(SAMPLE_SCAN)
    const rooms = [room, shapeRoom('l', 4600, 4000), shapeRoom('u', 6000, 4500), shapeRoom('rectangle', 3000, 2400), ...(scanned.ok ? [scanned.room] : [])]
    expect(rooms).toHaveLength(5)
    for (const market of MARKET) for (const r of rooms) {
      const items = suggest(r, market)
      for (const kind of ['sink', 'hob', 'fridge']) expect(items.map((i) => i.kind)).toContain(kind)
      expect(checks(r, market, items).filter((c) => c.level === 'fix')).toEqual([])
      expect(new Set(items.map((i) => i.id)).size).toBe(items.length)
      for (const i of items) expect(catalogue(market)[i.kind].widths).toContain(i.width)
    }
  })
  it('never suggests a walkway under a metre, or a hob jammed near a wall end', () => {
    const rooms = [room, shapeRoom('l', 4000, 3400), shapeRoom('l', 4600, 4000), shapeRoom('u', 4000, 3400), shapeRoom('u', 6000, 4500), shapeRoom('rectangle', 3000, 2400), shapeRoom('rectangle', 2000, 4000)]
    for (const market of MARKET) for (const r of rooms) {
      const items = suggest(r, market)
      expect(checks(r, market, items).filter((c) => /walkway/.test(c.text))).toEqual([])
      const hob = items.find((i) => i.kind === 'hob')!
      const end = walls(r)[hob.wall!]!.length - hob.offset - hob.width
      expect(Math.min(hob.offset, end)).toBeGreaterThanOrEqual(300)
    }
  })
  it('keeps suggested cabinets clear of doors', () => {
    const scanned = roomFromScan(SAMPLE_SCAN)
    if (!scanned.ok) throw new Error(scanned.reason)
    for (const market of MARKET) for (const i of suggest(scanned.room, market)) expect(blocksDoor(scanned.room, market, i)).toBe(false)
  })
  it('packs a run with the smallest gap and fewest cabinets', () => {
    expect(pack([600, 300], 1250)).toEqual([600, 600])
    expect(pack([1000, 900, 800, 600, 500, 450, 400, 300], 1300).reduce((a, b) => a + b)).toBe(1300)
    expect(pack([600], 500)).toEqual([])
  })
  it('puts the sink under the window', () => {
    const r = addOpening(room, 0, 'window', { width: 1200, height: 1100, sill: 1000 })!
    const sink = suggest(r, 'NG').find((i) => i.kind === 'sink')!
    expect(sink.wall).toBe(0)
    expect(Math.abs(footprint(r, 'NG', sink).centre.x - 1800)).toBeLessThanOrEqual(100)
  })
})

describe('quote', () => {
  const room = shapeRoom('rectangle', 3600, 3000)
  const design: Design = { id: '1', name: 'Test', market: 'NG', room, items: suggest(room, 'NG'), finish: presetFinish('forest-oak'), notes: '', updated: '' }
  const contact = { name: 'Ada', email: 'ada@example.com', phone: '', location: 'Lagos', project: 'Renovation' as const, message: '' }

  it('lists every cabinet, wall and the currency, with no price', () => {
    const text = quoteText(design, contact)
    expect(schedule(design).reduce((n, r) => n + r.count, 0)).toBe(design.items.length)
    for (const part of ['Wall A: 3600 mm', 'Wall D: 3000 mm', 'Naira', 'Reed + Oak', 'U604 ST9 Reed Green', 'Blum CLIP top BLUMOTION hinges', 'Ada', 'site measure']) expect(text).toContain(part)
    expect(text).not.toMatch(/[₦$]/)
  })
  it('says so when the room is only the sample', () => {
    expect(quoteText({ ...design, room: { ...room, source: 'sample' } }, contact)).toContain(room.existing.length ? 'not a real kitchen' : 'room not measured yet')
    expect(quoteText({ ...design, room: { ...room, source: 'sample', existing: [] } }, contact)).toContain('room not measured yet')
  })
  it('checks contact details', () => {
    expect(contactErrors(contact)).toEqual({})
    expect(Object.keys(contactErrors({ ...contact, name: ' ', email: 'x', phone: '12', location: '' }))).toEqual(['name', 'email', 'phone', 'location'])
  })
})

describe('drawing', () => {
  const room = shapeRoom('l', 4600, 4000)
  const scene = { room, items: suggest(room, 'NG'), market: 'NG' as const, finish: presetFinish('ink-brass') }
  it('draws only real numbers from every angle, inside the frame', () => {
    for (let turn = 0; turn < 360; turn += 15) {
      const { shapes, box } = spaceDrawing(scene, turn, 32)
      for (const s of shapes) for (const p of s.t === 'poly' ? s.pts : [s]) {
        expect(Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true)
        expect(p.x >= box.x && p.x <= box.x + box.width && p.y >= box.y && p.y <= box.y + box.height).toBe(true)
      }
    }
  })
  it('always finds a true back-to-front order, from every angle', () => {
    const scanned = roomFromScan(SAMPLE_SCAN)
    if (!scanned.ok) throw new Error(scanned.reason)
    let cycles = 0
    for (const market of MARKET) for (const r of [scanned.room, room, shapeRoom('u', 6000, 4500), shapeRoom('rectangle', 5200, 4000)]) {
      const items = suggest(r, market)
      const island = addItem(r, market, items, 'island')
      const solids = (island ? [...items, island] : items).map((i) => {
        const f = footprint(r, market, i)
        return { plan: f.corners, z0: f.spec.z, z1: f.spec.z + f.spec.height }
      })
      for (let turn = 0; turn < 360; turn += 5) {
        const a = (turn * Math.PI) / 180
        expect(backToFront(solids, { x: Math.sin(a), y: Math.cos(a) }, () => cycles++)).toHaveLength(solids.length)
      }
    }
    expect(cycles).toBe(0)
  })
  it('opens on a view that faces the cabinets', () => {
    const only = { ...scene, room: shapeRoom('rectangle', 4000, 3000), items: [{ id: 'a', kind: 'base' as const, width: 600, wall: 2, offset: 0, x: 0, y: 0, turned: false }] }
    expect([125, 215]).toContain(bestTurn(only))
  })
  it('labels every wall and escapes customer text in the PDF', () => {
    expect(planDrawing(scene).shapes.filter((s) => s.t === 'text' && /^[A-F] {2}/.test(s.text))).toHaveLength(6)
    expect(quoteHtml(scene, 'Quote', '<script>x</script>')).not.toContain('<script>')
  })
})

describe('moving walls', () => {
  const room = shapeRoom('rectangle', 4000, 3000)
  it('pushes any wall out or in and rounds to the step', () => {
    expect(lengths(moveWall(room, 0, 480, 50)!)).toEqual([4000, 3500, 4000, 3500])
    expect(lengths(moveWall(room, 3, -510, 50)!)).toEqual([3500, 3000, 3500, 3000])
    expect(moveWall(room, 1, -3950)).toBeNull()
    for (const shape of ['l', 'u'] as const) {
      const r = shapeRoom(shape, 6000, 4500)
      for (const w of walls(r)) expect(isValidOutline(moveWall(r, w.index, 200)!.corners)).toBe(true)
    }
  })
  it('leaves doors, cabinets and islands where they really are', () => {
    const r = addOpening(room, 0, 'window', { width: 1000, height: 1000, sill: 1000 })!
    const items: Item[] = [
      { id: 'a', kind: 'base', width: 600, wall: 0, offset: 0, x: 0, y: 0, turned: false },
      { id: 'b', kind: 'base', width: 600, wall: 0, offset: 3000, x: 0, y: 0, turned: false },
      { id: 'c', kind: 'island', width: 1200, wall: null, offset: 0, x: 2000, y: 1700, turned: false },
    ]
    const next = moveWall(r, 3, 500)!
    expect(next.openings[0]!.offset).toBe(r.openings[0]!.offset + 500)
    const moved = carryItems(items, r, next)
    expect(moved.map((i) => i.offset)).toEqual([500, 3500, 0])
    expect([moved[2]!.x, moved[2]!.y]).toEqual([2500, 1700])
    expect(moveWall(next, 3, -500)!.corners).toEqual(r.corners)
    expect(carryItems(moved, next, moveWall(next, 3, -500)!)).toEqual(items)
    expect(moveWall(r, 3, -1600)).toBeNull()
  })
  it('works out areas', () => {
    expect(formatArea(areas(room).floor, 'NG')).toBe('12.0 m²')
    expect(formatArea(areas(room).floor, 'US')).toBe('129 sq ft')
    expect(areas({ ...room, openSides: [0] }).wall).toBe(10_000 * 2700)
  })
})

describe('spacing', () => {
  const room = shapeRoom('rectangle', 4000, 3000)
  const unit = (patch: Partial<Item>): Item => ({ id: 'x', kind: 'base', width: 600, wall: 0, offset: 1000, x: 0, y: 0, turned: false, ...patch })
  const sizes = (items: Item[], item: Item) => Object.fromEntries(gaps(room, 'NG', items, item).map((g) => [g.side, g.size]))
  it('measures to the nearest wall or cabinet at the same height', () => {
    const a = unit({})
    expect(sizes([a], a)).toEqual({ left: 1000, right: 2400, front: 2400 })
    expect(sizes([a, unit({ id: 'y', offset: 1600 })], a).right).toBe(0)
    expect(sizes([a, unit({ id: 'y', kind: 'wall', offset: 1600 })], a).right).toBe(2400)
    expect(sizes([a, unit({ id: 'y', wall: 2, offset: 2400 })], a).front).toBe(1800)
  })
  it('sets an exact gap, on every wall and for a turned island', () => {
    for (const wall of [0, 1, 2, 3]) for (const side of ['left', 'right'] as const) {
      const item = unit({ wall })
      const next = setGap(room, 'NG', [item], item, side, 330)!
      expect(gaps(room, 'NG', [next], next).find((g) => g.side === side)!.size).toBe(330)
    }
    for (const turned of [false, true]) for (const side of ['left', 'right', 'front', 'back'] as const) {
      const island = unit({ kind: 'island', wall: null, width: 1200, x: 2000, y: 1500, turned })
      const next = setGap(room, 'NG', [island], island, side, 700)!
      expect(gaps(room, 'NG', [next], next).find((g) => g.side === side)!.size).toBe(700)
    }
  })
  it('puts a copy beside the original', () => {
    const a = unit({})
    const copy = duplicateItem(room, 'NG', [a], a)!
    expect([copy.wall, Math.abs(copy.offset - a.offset), copy.width]).toEqual([0, 600, 600])
    expect(copy.id).not.toBe(a.id)
  })
  it('lays the camera boxes exactly where the plan has them', () => {
    const r = shapeRoom('l', 4600, 4000)
    const items = suggest(r, 'NG')
    const tape = tapeOut(r, 'NG', items)!
    const ref = walls(r).find((w) => Math.round(w.length) === Math.round(tape.length * 1000))!
    tape.units.forEach((b, n) => {
      // Rebuild each corner the way the iPhone does: turn about the vertical, then place.
      const found = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => {
        const [lx, lz] = [(i! * b.width) / 2, (j! * b.depth) / 2]
        const x = (b.x + lx * Math.cos(b.turn) + lz * Math.sin(b.turn)) * 1000
        const z = (b.z - lx * Math.sin(b.turn) + lz * Math.cos(b.turn)) * 1000
        return { x: ref.a.x + ref.d.x * x + ref.n.x * z, y: ref.a.y + ref.d.y * x + ref.n.y * z }
      })
      footprint(r, 'NG', items[n]!).corners.forEach((c, i) => {
        expect(found[i]!.x).toBeCloseTo(c.x, 3)
        expect(found[i]!.y).toBeCloseTo(c.y, 3)
      })
    })
  })
})

describe('materials', () => {
  const unit = (kind: Item['kind'], width: number): Item => ({ id: kind + width, kind, width, wall: 0, offset: 0, x: 0, y: 0, turned: false })
  const need = (items: Item[], change: object = {}, market: Market = 'NG') =>
    materials({ id: '1', name: '', market, room: shapeRoom('rectangle', 4000, 3000), items, finish: { ...presetFinish('forest-oak'), ...change }, notes: '', updated: '' })
  const fittings = (m: ReturnType<typeof need>) => Object.fromEntries(m.fittings.map((f) => [f.name, f.count]))

  it('holds a clean range, and palettes only use boards from it', () => {
    expect(DECORS).toHaveLength(333)
    expect(new Set(DECORS.map((x) => x.id)).size).toBe(333)
    expect(shortList()).toHaveLength(24)
    for (const x of DECORS) {
      expect(x.color).toMatch(/^#[0-9a-f]{6}$/)
      expect(x.type).toBeDefined()
      for (const f of x.families) expect(FAMILIES[f]).toBeDefined()
    }
    for (const p of PRESETS) for (const slot of SLOT_KEYS) expect(slotDecors(slot, false).map((x) => x.id)).toContain(p[slot])
    for (const slot of SLOT_KEYS) for (const x of slotDecors(slot)) expect(sourceOf(slot, x.id)).toMatch(/^(Egger|Freedom) .+, PDF p\. \d+$/)
    expect([sourceOf('upper', 'H3303:ST10'), sourceOf('worktop', 'H3303:ST10')]).toEqual(['Egger Decorative Collection 26+, PDF p. 77', 'Egger Worktops 26+, PDF p. 12'])
    expect(decorPage(decor('H1113:ST10'))).toBe('https://www.egger.com/en/furniture-interior-design/decors/H1113_10')
    expect(decorPage(decor('U604:PM'))).toBeNull()
  })
  it('only offers boards in the forms Egger makes them', () => {
    const ids = (slot: Slot, all?: boolean) => slotDecors(slot, all).map((x) => x.id)
    expect([ids('worktop', false).length, ids('worktop').length, ids('splashback').length]).toEqual([8, 85 + 32, 85])
    expect(ids('lower')).not.toContain('F205:ST9')
    expect(ids('upper', false)).toHaveLength(23)
    expect(familiesFor('worktop', 'H1180:ST37').map(familyLabel)).toEqual(['Feelwood square edged worktop, 38 mm'])
  })
  it('keeps texture and worktop model as separate choices', () => {
    const f = withBoard(presetFinish('forest-oak'), 'worktop', 'F206:ST9')
    expect(familiesFor('worktop', 'F206:ST9')).toEqual(['P', 'K'])
    const thin = withBoard(f, 'worktop', 'F206:ST9', 'K')
    expect([familyLabel(f.made.worktop), familyLabel(thin.made.worktop)]).toEqual(['Postforming worktop, 38 mm', 'Compact laminate worktop, black core, 12 mm'])
    expect(choice(thin, 'worktop')).not.toBe(choice(f, 'worktop'))
    expect(withBoard(f, 'lower', 'U604:PM', 'P').made.lower).toBe('n')
  })
  it('searches by every word', () => {
    expect(search(DECORS, 'halifax natural').map((x) => x.id)).toContain('H1180:ST37')
    expect(search(DECORS, 'u604 pm').map((x) => x.id)).toEqual(['U604:PM'])
    expect(search(DECORS, 'zzz')).toEqual([])
  })
  it('only pairs boards that can be used in that place', () => {
    for (const w of slotDecors('worktop')) for (const slot of ['lower', 'splashback'] as const) for (const x of pairs(withBoard(presetFinish('forest-oak'), 'worktop', w.id), slot)) expect(familiesFor(slot, x.id).length).toBeGreaterThan(0)
    expect(pairs(presetFinish('lagos-terrazzo'), 'lower').map((x) => x.id)).toContain('U705:ST9')
  })
  it('brings older kitchens up to date', () => {
    const { made: _, tall: __, island: ___, ...now } = presetFinish('forest-oak')
    const old = { ...now, lower: 'U604', upper: 'H3303', worktop: 'F800', splashback: 'F800' }
    expect(upgradeFinish(old)).toEqual(presetFinish('forest-oak'))
    expect(upgradeFinish({ ...old, splashback: 'U115' })).toMatchObject({ splashback: 'U115:ST9', island: 'U604:ST9', tall: 'H3303:ST10' })
  })
  it('gives the studio a Blum code for each fitting', () => {
    const design = (change: object) => ({ id: '1', name: '', market: 'NG' as const, room: shapeRoom('rectangle', 4000, 3000), items: [unit('drawers', 600), unit('wall', 600)], finish: { ...presetFinish('forest-oak'), ...change }, notes: '', updated: '' })
    expect(fittingCodes(design({ lift: 'hs-top' })).map((f) => f.code?.[0])).toEqual(['DQD1XA', 'DQDELA', 'DQDZPC'])
    expect(fittingCodes(design({ opening: 'push', drawers: 'legrabox' }))[0]).toEqual({ use: 'Drawers', name: 'LEGRABOX with TIP-ON', code: null })
  })
  it('only offers lifts known to suit the wall cabinets', () => {
    for (const market of MARKET) expect(liftsFor(market).map((l) => l.key)).toEqual(['doors', 'hf-top', 'hs-top'])
    expect(LIFTS).toHaveLength(8)
  })
  it('counts fittings', () => {
    expect(fittings(need([unit('base', 600), unit('sink', 900), unit('drawers', 600), unit('larder', 600)]))).toEqual({ 'Blum CLIP top BLUMOTION hinges': 2 + 4 + 4, 'Blum TANDEM drawers': 3 })
    expect(fittings(need([unit('wall', 900), unit('wall', 400)], { lift: 'hf-top' }))).toEqual({ 'Blum CLIP top BLUMOTION hinges': 2, 'Blum AVENTOS HF top lifts': 1 })
    expect(need([unit('fridge', 600)]).fittings).toEqual([])
  })
  it('never pairs a soft-close hinge with push to open, or an oversized lift', () => {
    expect(hingeFor({ ...presetFinish('forest-oak'), opening: 'push' })).toBe('clip')
    expect(fittings(need([unit('wall', 900)], { lift: 'hk-top' }))).toEqual({ 'Blum CLIP top BLUMOTION hinges': 4 })
  })
  it('adds up front area', () => {
    const { boards } = need([unit('base', 1000), unit('wall', 1000)])
    expect(boards.find((b) => b.use === 'Base cabinet fronts')!.area).toBeCloseTo(0.72)
    expect(boards.find((b) => b.use === 'Wall cabinet fronts')).toMatchObject({ id: 'H3303:ST10', area: 0.72 })
  })
})

describe('finished kitchens', () => {
  it.each(MARKET)('all work as they are in %s', (market) => {
    const all = starters(market)
    expect(all.length).toBe(6)
    for (const s of all) {
      expect([s.key, checks(s.room, market, s.items).filter((c) => c.level === 'fix')]).toEqual([s.key, []])
      for (const kind of ['sink', 'hob', 'fridge']) expect([s.key, kind, s.items.some((i) => i.kind === kind)]).toEqual([s.key, kind, true])
      expect(s.room.source).toBe('sample')
    }
    expect(all.filter((s) => s.island).map((s) => s.key)).toEqual(['open-plan', 'family'])
  })
})

describe('shared links', () => {
  const kitchens = MARKET.flatMap((market) => starters(market).map((s) => ({ name: 'Adé’s kitchen', market, room: s.room, items: s.items, finish: s.finish })))
  const strip = (items: Item[]) => items.map(({ id: _, ...rest }) => rest)
  it('come back exactly, in a link short enough for a message', () => {
    for (const k of kitchens) {
      const code = toCode(k)
      expect(code).toMatch(/^[\w-]+$/)
      expect(code.length).toBeLessThan(1800)
      const back = fromCode(code)!
      expect([back.name, back.market, back.finish]).toEqual([k.name, k.market, k.finish])
      expect(strip(back.items)).toEqual(strip(k.items).map((i) => (i.wall === null ? i : { ...i, x: 0, y: 0, turned: false })))
      expect(back.room.corners).toEqual(k.room.corners)
      expect(checks(back.room, back.market, back.items)).toEqual(checks(k.room, k.market, k.items))
    }
  })
  it('still open when they were made by an earlier version', () => {
    const k = kitchens[0]!
    const pack = (d: unknown) => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(d)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
    const data = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(toCode(k).replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))))
    data[0] = 1
    data[5] = ['F205', 'H3303', 'F800', 'U115', null, 'handles', 'tandem', 'clip-blumotion', 'doors']
    expect(fromCode(pack(data))!.finish).toMatchObject({ lower: 'F205:ST9', island: 'F205:ST9', upper: 'H3303:ST10', tall: 'H3303:ST10', worktop: 'F800:ST9', splashback: 'U115:ST9' })
  })
  it('leave out notes and refuse anything broken or made up', () => {
    const k = kitchens[0]!
    expect(toCode({ ...k, notes: 'secret' } as never)).toBe(toCode(k))
    const code = toCode(k)
    const bend = (change: (d: any) => void) => {
      const d = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(code.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))))
      change(d)
      return btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(d)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
    }
    expect(fromCode(bend(() => {}))).not.toBeNull()
    for (const bad of ['', 'x', code.slice(0, -40), bend((d) => (d[0] = 4)), bend((d) => (d[3][5] = [[0, 0, 9000, 9000, 100]])), bend((d) => (d[3][6] = [[0, 5]])), bend((d) => (d[4][0][0] = 'constructor')), bend((d) => (d[4][0][2] = 99)), bend((d) => (d[4][0][1] = 1e9)), bend((d) => (d[5][0][0][0] = 'X1')), bend((d) => (d[5][0][0][1] = 'constructor')), bend((d) => d[5][0].pop()), bend((d) => (d[3][0] = [0, 0, 1, 1])), bend((d) => (d[3][2] = null))]) expect(fromCode(bad)).toBeNull()
  })
})

describe('tapping the 3D picture', () => {
  const s = starters('NG')[0]!
  const scene = { ...s, market: 'NG' as const }
  it('finds the cabinet and the part under the finger', () => {
    const picture = spaceDrawing(scene, bestTurn(scene), 32)
    const seen = new Set<string>()
    for (let x = picture.box.x; x < picture.box.x + picture.box.width; x += 60)
      for (let y = picture.box.y; y < picture.box.y + picture.box.height; y += 60) {
        const found = hit(picture, { x, y })
        if (found?.slot) seen.add(found.slot)
        if (found?.id) expect(find(s, found.id)).not.toBeNull()
      }
    expect([...seen].sort()).toEqual(['island', 'lower', 'splashback', 'upper', 'worktop'])
    expect(hit(picture, { x: picture.box.x - 500, y: picture.box.y - 500 })).toBeNull()
  })
})

describe('wall drawings and progress', () => {
  const s = starters('NG').find((x) => x.items.some((i) => i.kind === 'drawers')) ?? starters('NG')[0]!
  const design: Design = { id: 'd', name: 'Test', market: 'NG', room: s.room, items: s.items, finish: s.finish, notes: '', updated: '' }
  it('draws every cabinet on its wall, inside the wall', () => {
    for (const market of ['NG', 'US'] as const) for (const k of starters(market)) for (const w of wallsToShow(k)) {
      const { shapes, box } = wallDrawing({ room: k.room, items: k.items, market, finish: k.finish }, w)
      const length = walls(k.room)[w]!.length
      const drawn = shapes.flatMap((x) => (x.t === 'poly' && x.id ? [x] : []))
      expect(new Set(drawn.map((x) => x.id))).toEqual(new Set([...k.items.filter((i) => i.wall === w), ...openingsOn(k.room, w)].map((i) => i.id)))
      for (const p of drawn.flatMap((x) => x.pts)) {
        expect(p.x).toBeGreaterThanOrEqual(-1)
        expect(p.x).toBeLessThanOrEqual(length + 1)
      }
      for (const x of shapes) if (x.t === 'text') {
        expect(x.x).toBeGreaterThan(box.x)
        expect(x.y).toBeLessThan(box.y + box.height)
      }
    }
  })
  it('finds the worktop when it is tapped on a wall', () => {
    const w = wallsToShow(design)[0]!
    const base = design.items.find((i) => i.wall === w && i.kind !== 'wall' && i.kind !== 'hood' && i.kind !== 'fridge' && i.kind !== 'larder')!
    expect(hit(wallDrawing(design, w), { x: base.offset + 100, y: -885 })).toEqual({ id: base.id, slot: 'worktop' })
  })
  it('opens a confirmed choice again when it is changed', () => {
    const sure = Object.fromEntries(decisions(design).map((d) => [d.key, choice(design.finish, d.key)]))
    const done = { ...design, sure }
    expect(steps(done).find((x) => x.key === 'materials')!.done).toBe(true)
    const changed = { ...done, finish: { ...done.finish, lower: 'U999:ST19' } }
    expect(decisions(changed).filter((d) => !d.sure).map((d) => d.key)).toEqual(['lower'])
  })
  it('asks for the walls of a finished kitchen before anything else', () => {
    expect(steps(design).find((x) => !x.done)!.key).toBe('room')
    expect(steps({ ...design, room: { ...design.room, source: 'measured' } }).find((x) => !x.done)!.key).toBe('materials')
  })
})
