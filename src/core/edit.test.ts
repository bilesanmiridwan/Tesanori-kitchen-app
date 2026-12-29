import { describe, expect, it } from 'vitest'
import { hit, planDrawing, spaceDrawing, type Scene } from './drawing'
import { dims, drag, drawWall, find, flip, grab, grabMiddle, nudge, remove, resize, setDim, start, whyNot, type Plan } from './edit'
import { addItem, checks, footprint, problem, type Item } from './layout'
import { presetFinish } from './materials'
import { addOpening, doorLeaf, joinedTo, moveWall, openingsOn, partitionProblem, setThickness, setWallLength, shapeRoom, snapEnd, walls, type Opening, type Point, type Room } from './room'
import { fromCode, toCode } from './share'
import { frame, insideSeen, orbit, planLens, spaceLens, START, wallAt, wallLens, wheelZoom, zoomAt } from './view'

const DOOR = { width: 900, height: 2100, sill: 0 }
const WINDOW = { width: 1000, height: 1100, sill: 1050 }
const box = shapeRoom('rectangle', 4000, 3000)
const empty = (room: Room = box): Plan => ({ room, items: [] })
const finish = presetFinish('forest-oak')
const scene = (plan: Plan, more: Partial<Scene> = {}): Scene => ({ ...plan, market: 'NG', finish, ...more })
const opening = (plan: Plan, id: string) => plan.room.openings.find((o) => o.id === id)!
const LENSES = { plan: planLens, '3D': spaceLens(35, 32), 'steep 3D': spaceLens(-20, 65) }

describe('drawing a wall', () => {
  it('joins a wall within 50 mm and not beyond, whatever the zoom', () => {
    const picture = planDrawing(scene(empty()))
    const size = { width: 390, height: 420 }
    for (const zoom of [0.7, 1, 2.5, 8]) for (const [gap, joins] of [[0, true], [30, true], [49, true], [51, false], [120, false]] as const) {
      const shot = frame(picture.box, size, { ...START, zoom })
      // From the room, to the screen, and back: the route a finger takes.
      const seen = shot.toPicture(shot.toScreen({ x: 2000, y: 3000 - gap }))
      expect([zoom, gap, snapEnd(box, seen).wall !== null]).toEqual([zoom, gap, joins])
    }
    for (const [turn, tilt] of [[35, 32], [120, 20], [250, 70]] as const) {
      const lens = spaceLens(turn, tilt)
      for (const [gap, joins] of [[49, true], [51, false]] as const) expect(snapEnd(box, lens.onFloor(lens.project({ x: 2000, y: gap }, 0))).wall !== null).toBe(joins)
    }
  })
  it('previews the wall and what it joins, and changes nothing until it is kept', () => {
    const before = empty()
    const drawn = drawWall(before, 'NG', { x: 2010, y: 30 }, { x: 2060, y: 1800 })
    expect([drawn.a, drawn.b, drawn.length, drawn.joins, drawn.reason]).toEqual([{ x: 2010, y: 0 }, { x: 2010, y: 1800 }, 1800, ['Wall A', null], null])
    expect(before.room.partitions).toBeUndefined()
    expect(drawWall(before, 'NG', { x: 2000, y: 20 }, { x: 2030, y: 2960 }).joins).toEqual(['Wall A', 'Wall C'])
    expect(drawWall(before, 'NG', { x: 2000, y: 0 }, { x: 2024, y: 1973 }).length).toBe(1970)
    expect(drawWall(before, 'NG', { x: 2000, y: 1000 }, { x: 2040, y: 1020 }).reason).toBe('Draw a longer wall.')
    expect(drawWall(before, 'NG', { x: 2000, y: 1000 }, { x: 2000, y: 4000 }).reason).toBe('It goes outside the room.')
    expect(drawWall(before, 'NG', { x: 500, y: 0 }, { x: 3000, y: 10 }).reason).toBe('Wall A is already there.')
  })
  it('joins other new walls, but does not cross them, end in a door or run through a cabinet', () => {
    const one = drawWall(empty(), 'NG', { x: 2000, y: 0 }, { x: 2000, y: 1800 }).plan
    const tee = drawWall(one, 'NG', { x: 0, y: 1000 }, { x: 1920, y: 1000 })
    expect([tee.joins, tee.b, tee.reason]).toEqual([['Wall D', 'Wall E'], { x: 2000, y: 1000 }, null])
    expect(drawWall(one, 'NG', { x: 0, y: 1000 }, { x: 3000, y: 1000 }).reason).toBe('It crosses Wall E.')
    const corner = drawWall(one, 'NG', { x: 2000, y: 1800 }, { x: 3200, y: 1800 })
    expect([corner.joins[0], corner.reason]).toEqual(['Wall E', null])
    const door = empty(addOpening(box, 0, 'door', DOOR)!)
    expect(drawWall(door, 'NG', { x: 2000, y: 0 }, { x: 2000, y: 1500 }).reason).toBe('It would end in the middle of a door.')
    const cabinet = { room: box, items: [addItem(box, 'NG', [], 'base')!] }
    expect(drawWall(cabinet, 'NG', { x: 300, y: 0 }, { x: 300, y: 1500 }).reason).toMatch(/runs into the base cabinet/)
  })
  it('carries doors and cabinets on both sides, and blocks what runs into it', () => {
    let { plan } = drawWall(empty(shapeRoom('rectangle', 6000, 4000)), 'NG', { x: 3000, y: 0 }, { x: 3000, y: 4000 })
    const [front, back] = walls(plan.room).filter((w) => w.partition)
    expect([front!.n.x, back!.n.x]).toEqual([-1, 1])
    const room = addOpening(plan.room, front!.index, 'door', DOOR)!
    const [a, b] = [openingsOn(room, front!.index)[0]!, openingsOn(room, back!.index)[0]!]
    expect(b).toMatchObject({ offset: 4000 - a.offset - 900, hinge: 'right', swing: 'out' })
    const unit = (wall: number, offset: number): Item => ({ id: `u${wall}`, kind: 'base', width: 600, wall, offset, x: 0, y: 0, turned: false })
    plan = { room, items: [unit(front!.index, 100), unit(back!.index, 100)] }
    for (const i of plan.items) expect(problem(room, 'NG', i, plan.items)).toBeNull()
    expect(footprint(room, 'NG', plan.items[0]!).corners[0]!.x).toBe(2950)
    expect(problem(room, 'NG', unit(0, 2700), [])).toBe('It runs into Wall E.')
    expect(problem(room, 'NG', unit(back!.index, b.offset), [])).toBe('It blocks a door.')
    // Taking the wall away takes its door and cabinets, and keeps the rest.
    const kept = remove({ room, items: [...plan.items, unit(1, 0)] }, 'partition-1')
    expect([kept.room.partitions, kept.room.openings, kept.items.map((i) => i.id)]).toEqual([[], [], ['u1']])
  })
  it('stays joined when the room or the wall itself moves', () => {
    const { plan } = drawWall(empty(), 'NG', { x: 2000, y: 0 }, { x: 2000, y: 1800 })
    const room = addOpening(plan.room, 4, 'opening', { width: 800, height: 2100, sill: 0 })!
    const place = (r: Room) => {
      const w = walls(r)[4]!
      const o = r.openings[0]!
      return { x: w.a.x + w.d.x * o.offset + (r.origin?.x ?? 0), y: w.a.y + w.d.y * o.offset + (r.origin?.y ?? 0) }
    }
    for (const next of [moveWall(room, 0, 500)!, moveWall(room, 3, 400)!, setWallLength(room, 1, 3600)!]) {
      expect(partitionProblem(next, next.partitions![0]!)).toBeNull()
      expect(joinedTo(next, next.partitions![0]!, 'a')?.index).toBe(0)
      expect(place(next)).toEqual(place(room))
    }
    const held = grab({ room, items: [] }, 'NG', 'partition-1', planLens, { x: 2000, y: 900 })!
    const moved = drag(held, 'NG', planLens, { x: 1500, y: 900 })
    expect(moved.room.partitions![0]).toMatchObject({ a: { x: 1500, y: 0 }, b: { x: 1500, y: 1800 } })
    expect(moved.room.openings[0]!.offset).toBe(room.openings[0]!.offset)
  })
  it('types an exact length and distance, and sets thickness', () => {
    const { plan } = drawWall(empty(), 'NG', { x: 2000, y: 0 }, { x: 2000, y: 1800 })
    const long = setDim(plan, 'NG', 'partition-1', planLens, 'length', 2250) as Plan
    expect(long.room.partitions![0]!.b).toEqual({ x: 2000, y: 2250 })
    expect(typeof setDim(plan, 'NG', 'partition-1', planLens, 'length', 5000)).toBe('string')
    const near = dims(plan, 'NG', 'partition-1', planLens).find((d) => d.ref === 'Wall D')!
    expect(near.size).toBe(1950)
    const set = setDim(plan, 'NG', 'partition-1', planLens, near.key, 1200) as Plan
    expect(dims(set, 'NG', 'partition-1', planLens).find((d) => d.ref === 'Wall D')!.size).toBe(1200)
    expect(walls(setThickness(plan.room, 4, 200)!).slice(4).map((w) => w.a.x)).toEqual([1900, 2100])
    expect(setThickness(box, 0, 230)!.corners).toEqual(box.corners)
    expect([setThickness(box, 0, 20), setThickness(box, 0, 900)]).toEqual([null, null])
  })
})

describe('doors, windows and openings', () => {
  const room = addOpening(addOpening(box, 0, 'window', WINDOW)!, 0, 'door', DOOR)!
  const plan = empty(room)
  it.each(Object.entries(LENSES))('slide along their own wall in %s', (_, lens) => {
    for (const o of room.openings) {
      const w = walls(room)[0]!
      const spot = (s: number, z: number, t = 0): Point => lens.project({ x: w.a.x + w.d.x * s, y: w.a.y + w.d.y * s + t }, z)
      const held = grab(plan, 'NG', o.id, lens, spot(o.offset + 200, 1200))!
      // The finger wanders off the wall; the opening does not.
      const next = opening(drag(held, 'NG', lens, spot(o.offset + 290, lens === planLens ? 0 : 1200, lens === planLens ? 700 : 0)), o.id)
      const free = o.kind === 'window' ? 1500 + 90 : o.offset - 90
      expect(next).toEqual({ ...o, offset: o.kind === 'window' ? free : next.offset })
      for (const s of [-9000, 9000]) {
        const far = drag(held, 'NG', lens, spot(s, 1200))
        expect(whyNot(far, 'NG', o.id)).toBeNull()
        expect(opening(far, o.id)).toMatchObject({ wall: 0, sill: o.sill, width: o.width, height: o.height })
      }
    }
  })
  it('previews on an eligible wall only', () => {
    const draft = start(empty(), 'NG', 'door', 3)!
    expect(opening(draft.plan, draft.id).wall).toBe(3)
    const lens = spaceLens(35, 32)
    const w = walls(box)[0]!
    const q = lens.project({ x: 1500, y: 0 }, 1000)
    expect(wallAt(box, lens, q)!.index).toBe(w.index)
    const held = grabMiddle(draft.plan, 'NG', draft.id, lens, q)!
    expect(opening(drag(held, 'NG', lens, q, true), draft.id)).toMatchObject({ wall: 0, offset: 1050 })
    // Without `free` it keeps its wall.
    expect(opening(drag(held, 'NG', lens, q), draft.id).wall).toBe(3)
    const narrow = shapeRoom('rectangle', 4000, 800)
    const small = start(empty(narrow), 'NG', 'door')!
    const on = grabMiddle(small.plan, 'NG', small.id, planLens, { x: 4000, y: 400 })!
    expect(opening(drag(on, 'NG', planLens, { x: 4000, y: 400 }, true), small.id).wall % 2).toBe(0)
    expect(start(empty({ ...box, openSides: [0, 1, 2, 3] }), 'NG', 'window')).toBeNull()
  })
  it('measure to wall ends and neighbours, and take an exact distance from either', () => {
    const [win, door] = room.openings as [Opening, Opening]
    const list = dims(plan, 'NG', win.id, planLens)
    expect(list.map((d) => d.ref)).toEqual(door.offset < win.offset ? ['Door', 'Right end of Wall A'] : ['Left end of Wall A', 'Door'])
    for (const lens of Object.values(LENSES)) for (const key of ['left', 'right']) {
      const next = setDim(plan, 'NG', win.id, lens, key, 120) as Plan
      expect(dims(next, 'NG', win.id, lens).find((d) => d.key === key)!.size).toBe(120)
      expect(opening(next, win.id)).toMatchObject({ wall: 0, sill: 1050, width: 1000 })
    }
    expect(setDim(plan, 'NG', win.id, planLens, 'left', 3900)).toMatch(/^Use 0 mm to \d+ mm\. Any more and the window runs past the (door|right end)/)
  })
  it('move the way the arrow points, and stop at the ends', () => {
    const [win] = room.openings as [Opening]
    const right = nudge(plan, 'NG', win.id, planLens, 'right', 10)
    expect(opening(right, win.id).offset).toBe(win.offset + 10)
    expect(nudge(plan, 'NG', win.id, planLens, 'up', 10)).toBe(plan)
    // Seen from behind, right on the screen is the other way along the wall.
    expect(opening(nudge(plan, 'NG', win.id, spaceLens(180, 32), 'right', 10), win.id).offset).toBe(win.offset - 10)
    let far = plan
    for (let i = 0; i < 60; i++) far = nudge(far, 'NG', win.id, planLens, 'left', 100)
    expect(whyNot(far, 'NG', win.id)).toBeNull()
  })
  it('agree between plan and 3D for all four hinge and swing choices', () => {
    const base = empty(addOpening(box, 0, 'door', DOOR)!)
    const id = base.room.openings[0]!.id
    const w = walls(box)[0]!
    const seen = new Set<string>()
    for (const hinge of [0, 1]) for (const swing of [0, 1]) {
      let next = base.room
      if (hinge) next = flip(next, id, 'hinge')
      if (swing) next = flip(next, id, 'swing')
      const o = next.openings[0]!
      const { hinge: _, swing: __, ...rest } = o
      expect(rest).toEqual(base.room.openings[0])
      const leaf = doorLeaf(w, o)
      const middle = o.offset + o.width / 2
      expect([leaf.hinge.x > middle, leaf.at(90).y < 0]).toEqual([hinge === 1, swing === 1])
      // Closed, the leaf spans the frame.
      expect(Math.abs(leaf.at(0).x - leaf.hinge.x)).toBeCloseTo(o.width - 70)
      // Plan: the arc runs from closed to open, and the leaf stands at its open end.
      const arc = planDrawing(scene({ room: next, items: [] })).shapes.find((s) => s.t === 'poly' && s.pts.length === 13)!
      if (arc.t !== 'poly') throw new Error()
      expect([arc.pts[0]!.x, arc.pts[12]!.y]).toEqual([leaf.at(0).x, leaf.at(90).y])
      // 3D: the same hinge, and the free end on the same side of the wall.
      const lens = spaceLens(20, 40)
      const points = spaceDrawing(scene({ room: next, items: [] }), 20, 40).shapes.flatMap((s) => (s.t === 'poly' && s.id === id && !s.touch ? s.pts : []))
      const has = (p: Point, z: number) => points.some((q) => Math.hypot(q.x - lens.project(p, z).x, q.y - lens.project(p, z).y) < 0.01)
      expect([has(leaf.hinge, o.height - 39), has(leaf.at(70), o.height - 39)]).toEqual([true, true])
      expect(Math.sign(leaf.at(70).y)).toBe(swing ? -1 : 1)
      seen.add(JSON.stringify([leaf.hinge, leaf.at(90)]))
    }
    expect(seen.size).toBe(4)
    const twice = flip(flip(base.room, id, 'hinge'), id, 'hinge').openings[0]!
    expect(doorLeaf(w, twice).hinge).toEqual(doorLeaf(w, base.room.openings[0]!).hinge)
  })
  it('leave an opening empty right through the wall, and a door with frame, leaf and handle', () => {
    const lens = spaceLens(20, 40)
    const drawn = (kind: 'opening' | 'door', change: object = {}) => {
      const r = addOpening(box, 0, kind, DOOR)!
      return spaceDrawing(scene({ room: resize(r, r.openings[0]!.id, change)!, items: [] }), 20, 40)
    }
    const inside = (pts: Point[], p: Point) => pts.reduce((on, a, i) => {
      const b = pts[(i + 1) % pts.length]!
      return a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x ? !on : on
    }, false)
    const hole = drawn('opening')
    for (const s of [1700, 2000, 2300]) for (const z of [600, 1200, 1900]) for (const t of [0, -100]) {
      const p = lens.project({ x: s, y: t }, z)
      const over = hole.shapes.filter((x) => x.t === 'poly' && x.fill && inside(x.pts, p) && !(x.holes ?? []).some((h) => inside(h, p)))
      expect(over).toEqual([])
      expect(hit(hole, p)?.id).toBe('opening-1')
    }
    const looks = (['lever', 'knob', 'pull', 'bar'] as const).map((handle) => JSON.stringify(drawn('door', { handle }).shapes))
    expect(new Set(looks).size).toBe(4)
  })
})

describe('moving things in 3D', () => {
  const room = shapeRoom('rectangle', 5000, 4400)
  const base = addItem(room, 'NG', [], 'base')!
  const upper = addItem(room, 'NG', [base], 'wall')!
  const island = addItem(room, 'NG', [base, upper], 'island')!
  const plan: Plan = { room, items: [base, upper, island] }
  it('drags to the same place as on plan', () => {
    const lens = spaceLens(35, 32)
    for (const item of plan.items) {
      const f = footprint(room, 'NG', item)
      const z = f.spec.z + f.spec.height / 2
      const to = { x: f.centre.x + 700, y: f.centre.y + 200 }
      const flat = drag(grab(plan, 'NG', item.id, planLens, f.centre)!, 'NG', planLens, to)
      const deep = drag(grab(plan, 'NG', item.id, lens, lens.project(f.centre, z))!, 'NG', lens, lens.project(to, z))
      expect(deep).toEqual(flat)
      expect(flat.items.find((i) => i.id === item.id)).not.toEqual(item)
    }
  })
  it('steps the way the arrow points on the screen', () => {
    for (const turn of [0, 20, 90, 160, 250, 340]) {
      const lens = spaceLens(turn, 32)
      for (const [key, x, y] of [['right', 1, 0], ['left', -1, 0], ['up', 0, -1], ['down', 0, 1]] as const) {
        const next = nudge(plan, 'NG', island.id, lens, key, 10).items[2]!
        const [a, b] = [lens.project(island, 0), lens.project(next, 0)]
        expect(Math.hypot(next.x - island.x, next.y - island.y)).toBe(10)
        expect((b.x - a.x) * x + (b.y - a.y) * y).toBeGreaterThan(0)
      }
    }
  })
  it('sets the same distances from any view', () => {
    for (const lens of [planLens, spaceLens(35, 32), wallLens(walls(room)[base.wall!]!)]) {
      const next = setDim(plan, 'NG', base.id, lens, 'left', 450) as Plan
      expect(dims(next, 'NG', base.id, lens).find((d) => d.key === 'left')!.size).toBe(450)
    }
    expect(setDim(plan, 'NG', base.id, planLens, 'left', 4900)).toMatch(/end of the wall/)
  })
})

describe('the camera', () => {
  const picture = { x: -100, y: -200, width: 5000, height: 4000 }
  const size = { width: 800, height: 600 }
  it('comes closer when the wheel rolls up, around the pointer', () => {
    expect(wheelZoom(-100)).toBeGreaterThan(1)
    expect(wheelZoom(100)).toBeLessThan(1)
    const at = { x: 300, y: 250 }
    const spot = frame(picture, size, START).toPicture(at)
    const near = zoomAt(START, picture, size, at, 2)
    const now = frame(picture, size, near).toScreen(spot)
    expect([near.zoom, Math.round(now.x), Math.round(now.y)]).toEqual([2, 300, 250])
    let c = START
    for (let i = 0; i < 80; i++) c = zoomAt(c, picture, size, at, 0.8)
    expect(c).toEqual({ zoom: 0.7, x: 0.5, y: 0.5 })
  })
  it('never goes under the floor, over the top or behind the only wall', () => {
    const from = { turn: 35, tilt: 32 }
    expect([orbit(box, from, { turn: 35, tilt: -60 }).tilt, orbit(box, from, { turn: 35, tilt: 170 }).tilt]).toEqual([14, 80])
    expect(orbit(box, from, { turn: 395, tilt: 32 }).turn).toBeCloseTo(395)
    const single = { ...box, openSides: [1, 2, 3] }
    for (const turn of [400, -400]) {
      const stop = orbit(single, { turn: 0, tilt: 32 }, { turn, tilt: 32 }).turn
      expect(Math.abs(stop)).toBeLessThan(90)
      expect(insideSeen(single, stop)).toBeGreaterThanOrEqual(0.2)
    }
  })
})

describe('keeping the changes', () => {
  it('saves and shares new walls, thickness and door choices', () => {
    let { plan } = drawWall(empty(shapeRoom('rectangle', 6000, 4000)), 'NG', { x: 3000, y: 0 }, { x: 3000, y: 2500 })
    let room = setThickness(plan.room, 0, 230)!
    room = addOpening(room, 4, 'door', DOOR)!
    room = resize(flip(flip(room, 'door-1', 'hinge'), 'door-1', 'swing'), 'door-1', { handle: 'knob' })!
    plan = { room, items: [addItem(room, 'NG', [], 'base', 5)!] }
    expect(plan.items[0]!.wall).toBe(5)
    expect(JSON.parse(JSON.stringify(plan))).toEqual(plan)
    const back = fromCode(toCode({ name: 'K', market: 'NG', ...plan, finish }))!
    expect([back.room.partitions, back.room.thickness, back.room.openings.map(({ id: _, ...o }) => o)]).toEqual([room.partitions, { 0: 230 }, room.openings.map(({ id: _, ...o }) => o)])
    expect(checks(back.room, 'NG', back.items)).toEqual(checks(room, 'NG', plan.items))
    expect(find(plan, 'partition-1')?.type).toBe('partition')
  })
})
