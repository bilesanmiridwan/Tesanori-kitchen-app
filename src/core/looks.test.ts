import { describe, expect, it } from 'vitest'
import { assign, cautions, changes, inScope, ownGroups, repaint, scopes, tidy, valueFor } from './assign'
import { APPS, applicationOf, applications, checkFit, findParts } from './hardware'
import { checks, type Design, type Item } from './layout'
import { bestTurn, callouts, spaceDrawing } from './drawing'
import { layout, LAYOUTS } from './layouts'
import { LOOKS } from './looks'
import { splashSpan, choice, decor, familiesFor, LOOK_PALETTES, materials, presetFinish, SLOT_KEYS, slotDecors, slotsIn, valueOn } from './materials'
import { decisions } from './progress'
import { finishSchedule } from './schedule'
import { BOARD, faces, sameFinishes, snapshot, tiles, without, withOption } from './mood'
import { packageHtml } from './pack'
import { quoteText } from './quote'
import { shapeRoom, walls } from './room'
import { fromCode, toCode } from './share'
import { starters } from './starters'

const unit = (id: string, kind: Item['kind'], offset: number, width = 600, more: Partial<Item> = {}): Item => ({ id, kind, width, wall: 0, offset, x: 0, y: 0, turned: false, ...more })
const room = shapeRoom('rectangle', 4000, 3000)
const finish = presetFinish('forest-oak')
const items = [unit('a', 'base', 0), unit('s', 'sink', 600, 800), unit('b', 'base', 1400), unit('c', 'base', 2600), unit('w', 'wall', 0), unit('d', 'drawers', 0, 600, { wall: 1, offset: 900 })]
const design = (more: Partial<Design> = {}): Design => ({ id: '1', name: 'K', market: 'NG', room, items, finish, notes: '', updated: '', ...more })
const place = { room, market: 'NG' as const }

describe('finishes on part of a kitchen', () => {
  it('reach one cabinet, the run it stands in, or its whole zone', () => {
    const ids = (scope: 'one' | 'run' | 'zone', part: 'front' | 'worktop' = 'front') => inScope(place, items, items[0]!, part, scope).map((i) => i.id)
    expect([ids('one'), ids('run'), ids('zone')]).toEqual([['a'], ['a', 's', 'b'], ['a', 's', 'b', 'c', 'd']])
    expect(scopes(place, items, items[0]!, 'front').map((s) => s.scope)).toEqual(['one', 'run', 'zone'])
    expect(scopes(place, items, items[4]!, 'front').map((s) => s.scope)).toEqual(['one'])
    expect(scopes(place, items, items[4]!, 'worktop')).toEqual([])
  })
  it('never move or resize anything, and a whole zone clears single choices', () => {
    const one = assign(place, { finish, items }, items[0]!, 'front', 'H3734:ST9 b', 'one')
    expect(one.finish).toBe(finish)
    expect(one.items.map(({ own: _, ...i }) => i)).toEqual(items)
    expect(valueOn(one.finish, one.items[0]!, 'front', 'NG')).toBe('H3734:ST9 b')
    expect(valueOn(one.finish, one.items[1]!, 'front', 'NG')).toBe('U604:ST9 b')
    const all = assign(place, one, one.items[0]!, 'front', 'U640:ST9 b', 'zone')
    expect([all.items, all.finish.lower]).toEqual([items, 'U640:ST9'])
    expect(assign(place, one, one.items[0]!, 'front', choice(finish, 'lower'), 'one').items).toEqual(items)
    expect(repaint(one.items)).toEqual(items)
  })
  it('are counted, listed and scheduled apart from the zone', () => {
    const { items: mixed } = assign(place, { finish, items }, items[0]!, 'front', 'H3734:ST9 b', 'one')
    const rows = materials(design({ items: mixed })).boards.filter((b) => b.use === 'Base cabinet fronts')
    expect(rows.map((b) => b.id).sort()).toEqual(['H3734:ST9', 'U604:ST9'])
    expect(rows.reduce((s, b) => s + b.area, 0)).toBeCloseTo(materials(design()).boards.find((b) => b.use === 'Base cabinet fronts')!.area)
    expect(ownGroups('NG', mixed).map((g) => g.items.map((i) => i.id))).toEqual([['a']])
    const d = design({ items: mixed })
    expect(finishSchedule(d).rows).toEqual([])
    const key = 'own:front:H3734:ST9 b' as const
    const { rows: sure, open } = finishSchedule({ ...d, sure: { [key]: choice(finish, key) } })
    expect(sure).toHaveLength(1)
    expect(sure[0]).toMatchObject({ product: 'Natural Dijon Walnut', maker: 'Egger', code: 'H3734 ST9', zone: 'Wall A: base cabinet' })
    expect(sure[0]!.source).toMatch(/^Egger .+ p\. \d+$/)
    expect(open).toHaveLength(decisions(d).length - 1)
    expect(quoteText(d, { name: 'A', email: '', phone: '', location: '', project: 'New kitchen', message: '' })).toContain('Cabinet front for Wall A: base cabinet: Natural Dijon Walnut')
  })
  it('says when a worktop changes thickness', () => {
    const said = (value: string) => cautions(place, finish, 'worktop', value, items.slice(0, 3)).join(' ')
    expect(said('F206:ST9 K')).toMatch(/^Thickness changes from 38 mm to 12 mm/)
    expect(said('F206:ST9 P')).toBe('')
    const stone = slotDecors('worktop').find((d) => d.reference)!
    expect(said(valueFor(finish, 'worktop', 'worktop', stone.id))).toMatch(/thickness is not known.+design reference/)
    expect(cautions(place, finish, 'worktop', 'F206:ST9 C', [unit('i', 'island', 0, 1800, { wall: null, depth: 1000 })]).join(' ')).toMatch(/join/)
  })
  it('forgets a custom board nobody uses', () => {
    const own = { ...finish, customs: [{ id: 'custom:a', category: 'front' as const, name: 'Mine', color: '#112233' }, { id: 'custom:t', category: 'tap' as const, name: 'Tap', color: '#112233' }] }
    expect(tidy({ finish: own, items }).finish.customs!.map((c) => c.id)).toEqual(['custom:t'])
    expect(tidy(assign(place, { finish: own, items }, items[0]!, 'front', 'custom:a x', 'one')).finish.customs).toHaveLength(2)
  })
})

describe('kitchen looks', () => {
  it('use boards made for each surface, and start with three different ones', () => {
    expect(LOOKS).toHaveLength(3)
    expect(new Set(LOOKS.map((l) => l.style)).size).toBe(3)
    for (const p of LOOK_PALETTES) for (const slot of SLOT_KEYS) {
      expect([p.key, slot, decor(p[slot]).id]).toEqual([p.key, slot, p[slot]])
      expect([p.key, slot, familiesFor(slot, p[slot]).length > 0]).toEqual([p.key, slot, true])
    }
  })
  it('say what they would change', () => {
    const list = changes('NG', { finish, items }, presetFinish('olive-grove', finish))
    expect(list.map((c) => c.zone)).toEqual(['lower', 'upper', 'worktop', 'splashback', 'pull'])
    expect(changes('NG', { finish, items }, finish)).toEqual([])
  })
})

describe('layout templates', () => {
  it.each(['NG', 'US'] as const)('are complete rooms without problems in %s', (market) => {
    for (const { key, walls } of LAYOUTS) for (const island of [false, true]) {
      const l = layout(market, key, island)
      if (!l) { expect([key, island]).toEqual([key, true]); continue }
      expect([key, island, checks(l.room, market, l.items).filter((c) => c.level === 'fix')]).toEqual([key, island, []])
      for (const kind of ['sink', 'hob', 'fridge']) expect([market, key, island, kind, l.items.some((i) => i.kind === kind)]).toEqual([market, key, island, kind, true])
      expect([key, new Set(l.items.flatMap((i) => (i.wall === null ? [] : [i.wall])))]).toEqual([key, new Set(walls)])
      expect(l.items.some((i) => i.kind === 'island')).toBe(island)
    }
  })
})

describe('look pictures', () => {
  it('have a place to tap for every material, and draw the same each time', () => {
    for (const look of LOOKS) for (const market of ['NG', 'US'] as const) {
      const l = layout(market, look.shown, true) ?? layout(market, look.shown)!
      const scene = { room: l.room, items: l.items, market, finish: presetFinish(look.key) }
      const picture = spaceDrawing(scene, bestTurn(scene), 28, { rich: true })
      expect(JSON.stringify(picture)).toBe(JSON.stringify(spaceDrawing(scene, bestTurn(scene), 28, { rich: true })))
      const keys = callouts(picture).map((c) => c.key)
      for (const slot of [...slotsIn(l.items), 'pull', 'tap'] as const) expect([look.key, market, slot, keys.includes(slot)]).toEqual([look.key, market, slot, true])
    }
  })
})

describe('fittings', () => {
  it('read the whole list', () => {
    expect(APPS).toHaveLength(136)
    expect(APPS.find((a) => a.code === 'DQDW6P')).toMatchObject({ group: 'AVENTOS HKi', context: 'Standard or TIP-ON', limits: { h: 600, w: 1800, kg: 18, side: [16, 25] } })
  })
  it('find exact part numbers and never make one up', () => {
    expect(findParts('171A5010')[0]!.part).toBe('171A5010')
    expect(findParts('ZZZ999')).toEqual([])
  })
  it('ask for the missing measurements before a fit can be confirmed', () => {
    const d = design()
    for (const kind of ['drawers', 'hinges'] as const) {
      expect(applications(finish, kind).length).toBeGreaterThan(0)
      expect(checkFit(d, kind)!.missing).toEqual(checkFit(d, kind)!.needs)
    }
    const app = applicationOf(finish, 'drawers')!
    const deep = checkFit(design({ finish: { ...finish, fit: { drawers: { code: app.code, load: 500, length: 700, thick: 18 } } } }), 'drawers')!
    expect([deep.missing, deep.problems.length]).toEqual([[], 2])
    expect(checkFit(d, 'lift')).toBeNull()
  })
})

describe('links with finishes of their own', () => {
  const custom = { id: 'custom:ab1', category: 'worktop' as const, name: 'Terrazzo', color: '#aabbcc', thick: 30, link: 'https://example.com/a', image: 'data:image/jpeg;base64,AAAA' }
  const app = applicationOf(finish, 'drawers')!
  const rich = design({
    finish: { ...finish, pull: 'knob brass', customs: [custom], fit: { drawers: { code: app.code, load: 30, ok: true, parts: ['171A5010'] } } },
    items: items.map((i) => (i.id === 'a' ? { ...i, own: { worktop: 'custom:ab1 x', front: 'H3734:ST9 b', pull: 'cup black' } } : i)),
  })
  it('come back without the picture', () => {
    const back = fromCode(toCode(rich))!
    const { image: _, ...sent } = custom
    expect(back.finish).toEqual({ ...rich.finish, customs: [sent] })
    expect(back.items[0]!.own).toEqual(rich.items[0]!.own)
  })
  it('refuse unsafe addresses and boards in the wrong place', () => {
    const bad = (f: Partial<Design['finish']>, own?: Item['own']) => fromCode(toCode({ ...rich, finish: { ...rich.finish, ...f }, items: own ? [{ ...items[0]!, own }] : items }))
    expect(bad({})).not.toBeNull()
    expect(bad({ customs: [{ ...custom, link: 'javascript:alert(1)' }] })).toBeNull()
    expect(bad({ customs: [{ ...custom, color: 'url(x)' }] })).toBeNull()
    expect(bad({ pull: 'bar gold' })).toBeNull()
    expect(bad({}, { front: 'custom:ab1 x' })).toBeNull()
    expect(bad({}, { worktop: 'custom:zz x' })).toBeNull()
    expect(bad({}, { front: 'F206:ST9 K' })).toBeNull()
  })
  it('stay as short as before for a plain kitchen', () => {
    const s = starters('NG')[0]!
    expect(toCode({ name: 'K', market: 'NG', room: s.room, items: s.items, finish: s.finish }).length).toBeLessThan(1800)
  })
})

describe('moodboard and client document', () => {
  const full = design({ finish: { ...presetFinish('olive-grove'), customs: [{ id: 'custom:s', category: 'sink', name: 'Stone <b>sink', color: '#ccbbaa', image: 'data:image/jpeg;base64,AAAA', link: 'https://example.com/?a=1&b="' }] }, pictures: [{ id: 'pic:1', name: 'Garden', image: 'data:image/jpeg;base64,BBBB', ratio: 1.5 }] })
  it('shows the kitchen, its finishes, fittings and pictures once each, all on the board', () => {
    const all = tiles(full)
    expect(all.map((t) => t.ref)).toEqual(faces(full).map((f) => f.ref))
    expect(all.map((t) => t.ref)).toEqual(expect.arrayContaining(['view', 'lower', 'upper', 'worktop', 'splashback', 'opening', 'drawers', 'hinges', 'custom:s', 'pic:1']))
    for (const t of all) expect([t.ref, t.x >= 0 && t.y >= 0 && t.x + t.w <= 1 && t.y + t.h <= BOARD]).toEqual([t.ref, true])
  })
  it('keeps what was moved, leaves out what was taken off and follows changes', () => {
    const moved = { ...full, mood: without({ tiles: tiles(full).map((t) => (t.ref === 'lower' ? { ...t, x: 0.5 } : t)), hidden: [] }, 'drawers') }
    expect(tiles(moved).find((t) => t.ref === 'lower')!.x).toBe(0.5)
    expect(tiles(moved).some((t) => t.ref === 'drawers')).toBe(false)
    expect(tiles({ ...moved, pictures: [] }).some((t) => t.ref === 'pic:1')).toBe(false)
  })
  it('brings back an alternative without moving a cabinet', () => {
    const a = snapshot(full, 'a', 'A')
    const other = { ...full, finish, items: assign(place, full, full.items[0]!, 'front', 'H3734:ST9 b', 'one').items }
    const back = withOption(other, a)
    expect([back.finish, back.items]).toEqual([full.finish, full.items])
    expect([sameFinishes(full, a), sameFinishes(other, a)]).toEqual([true, false])
  })
  it('puts only confirmed choices in the schedule and never trusts typed text', () => {
    const html = packageHtml({ ...full, sure: { lower: choice(full.finish, 'lower'), 'custom:s': choice(full.finish, 'custom:s') } }, '<script>x</script>')
    expect(html).not.toMatch(/<script|<b>sink|b="">/)
    const table = html.slice(html.indexOf('<table>'), html.indexOf('</table>'))
    expect(table).toContain('U640 ST9')
    expect(table).toContain('Stone &lt;b&gt;sink')
    expect(table).not.toContain('Dijon')
    expect(html).toContain('Still to confirm')
    expect(html.match(/data:image\/jpeg/g)).toHaveLength(2)
  })
})

it('runs the splashback into a corner that the next wall fills, and counts it once', () => {
  const l = layout('NG', 'u')!
  const on = l.items.filter((i) => i.wall === 0 && splashSpan({ ...l, market: 'NG' }, i)[1] - splashSpan({ ...l, market: 'NG' }, i)[0] > i.width)
  expect(on.length).toBeGreaterThan(0)
  const spans = l.items.filter((i) => i.wall === 0 && ['base','sink','drawers','hob','dishwasher'].includes(i.kind)).map((i) => splashSpan({ ...l, market: 'NG' }, i)).sort((a, b) => a[0] - b[0])
  expect(spans[0]![0]).toBe(0)
  for (const [i, s] of spans.entries()) if (i) expect(s[0]).toBeGreaterThanOrEqual(spans[i - 1]![1])
})

it('leaves no hole along the base cabinets of a template that is too narrow for a cabinet', () => {
  for (const market of ['NG', 'US'] as const) for (const { key } of LAYOUTS) for (const island of [false, true]) {
    const l = layout(market, key, island)
    if (!l) continue
    for (const wall of walls(l.room)) {
      const row = l.items.filter((i) => i.wall === wall.index && !['wall', 'hood'].includes(i.kind)).sort((a, b) => a.offset - b.offset)
      if (!row.length) continue
      // Cabinets on the wall before take up the corner.
      const n = l.room.corners.length
      const turn = l.items.some((i) => i.wall === (wall.index + n - 1) % n && !['wall', 'hood'].includes(i.kind) && walls(l.room)[i.wall!]!.length - i.offset - i.width < 80)
      let end = turn ? 600 : 0
      for (const i of row) {
        expect([market, key, island, wall.index, i.kind, i.offset - end <= 60]).toEqual([market, key, island, wall.index, i.kind, true])
        end = i.offset + i.width
      }
    }
  }
})
