import { bestTurn, cropped, escape, fittingDrawing, pullDrawing, spaceDrawing, swatchDrawing, toSvg, type Drawing } from './drawing'
import type { Design, Mood, Option, Tile } from './layout'
import { CATEGORIES, choice, isCustom, isPart, materialOf, parseValue, PARTS, SLOTS, valueLabel, type Finish, type Part } from './materials'
import { decisions } from './progress'
import { parsePull, PULLS } from './pulls'

/** The board is a little taller than it is wide. */
export const BOARD = 1.3
export interface Face {
  ref: string
  title: string
  note: string
  drawing?: Drawing
  /** The person's own picture. */
  image?: string
  /** Pictures and the view fill their tile. Sketches keep a margin. */
  fill?: boolean
}

const part = (key: string): Part => (key.startsWith('own:') ? (key.split(':')[1] as Part) : key === 'worktop' || key === 'splashback' ? key : 'front')
/** Everything that belongs on the board: the kitchen, what it is made of, its fittings and the person's own pictures. */
export function faces(design: Design): Face[] {
  const { finish } = design
  const material = (ref: string, p: Part, value: string, title: string): Face => {
    const { id } = parseValue(value)
    const { name, color } = valueLabel(finish, p, value)
    const image = isCustom(id) ? finish.customs?.find((c) => c.id === id)?.image : undefined
    if (image) return { ref, title: name, note: title, image, fill: true }
    if (p === 'pull' && !isCustom(id)) return { ref, title: name, note: title, drawing: pullDrawing(parsePull(value).style, PULLS.metal(value), materialOf(finish, finish.lower).color), fill: true }
    return { ref, title: name, note: title, drawing: swatchDrawing({ ...materialOf(finish, id), color }, 900, 900), fill: true }
  }
  const scene = { ...design, selected: null }
  return [
    ...(design.items.length ? [{ ref: 'view', title: design.name, note: 'Your kitchen', drawing: cropped(spaceDrawing(scene, bestTurn(scene), 30, { rich: true }).shapes) }] : []),
    ...decisions(design).flatMap((d): Face[] => {
      if (d.slot) return [material(d.key, part(d.key), choice(finish, d.key), SLOTS[d.slot])]
      if (d.key.startsWith('own:')) return [material(d.key, part(d.key), d.key.slice(d.key.indexOf(':', 4) + 1), `${PARTS[part(d.key)]}, single choice`)]
      if (d.key === 'opening') return finish.opening === 'handles' && finish.pull ? [material('opening', 'pull', finish.pull, 'Handles')] : []
      if (d.key === 'drawers' || d.key === 'hinges' || (d.key === 'lift' && finish.lift !== 'doors')) return [{ ref: d.key, title: d.name, note: d.label, drawing: fittingDrawing(d.key) }]
      const c = finish.customs?.find((x) => x.id === d.key && !isPart(x.category))
      return c ? [{ ref: c.id, title: c.name, note: CATEGORIES[c.category], ...(c.image ? { image: c.image } : { drawing: swatchDrawing(materialOf(finish, c.id), 900, 900) }), fill: true }] : []
    }),
    ...(design.pictures ?? []).map((p) => ({ ref: p.id, title: p.name, note: '', image: p.image, fill: true })),
  ]
}

/** Places for a new board, the kitchen first. */
const SPOTS = [
  [0.04, 0.04, 0.58, 0.44], [0.65, 0.04, 0.31, 0.34], [0.65, 0.41, 0.31, 0.22], [0.04, 0.51, 0.28, 0.34], [0.35, 0.51, 0.27, 0.21], [0.35, 0.75, 0.27, 0.21],
  [0.65, 0.66, 0.31, 0.21], [0.04, 0.88, 0.28, 0.18], [0.35, 0.99, 0.27, 0.27], [0.65, 0.9, 0.31, 0.18], [0.04, 1.09, 0.28, 0.17], [0.65, 1.11, 0.31, 0.15],
] as const
const free = (n: number): Omit<Tile, 'ref'> => {
  const [x, y, w, h] = SPOTS[n] ?? [0.08 + ((n * 0.17) % 0.6), 0.2 + ((n * 0.23) % 0.8), 0.26, 0.2]
  return { x, y, w, h }
}
/** The tiles to show, back to front. New choices take the next free place; those no longer used disappear. */
export function tiles(design: Design, list: Face[] = faces(design)): Tile[] {
  const { mood } = design
  const kept = (mood?.tiles ?? []).filter((t) => list.some((f) => f.ref === t.ref))
  const fresh = list.filter((f) => !kept.some((t) => t.ref === f.ref) && !mood?.hidden.includes(f.ref))
  const taken = (s: Omit<Tile, 'ref'>) => kept.some((t) => Math.abs(t.x - s.x) < 0.05 && Math.abs(t.y - s.y) < 0.05)
  let n = 0
  return [...kept, ...fresh.map((f) => {
    // The first place is wide, for the picture of the kitchen.
    if (!n && f.ref !== 'view') n = 1
    while (n < SPOTS.length && taken(free(n))) n++
    const spot = free(n++)
    const ratio = design.pictures?.find((p) => p.id === f.ref)?.ratio
    return { ref: f.ref, ...spot, ...(ratio ? { h: Math.min(0.5, spot.w / ratio) } : null) }
  })]
}
const clamp = (v: number, low: number, high: number) => Math.max(low, Math.min(high, v))
/** Part of a tile always stays on the board, so it can be taken back. */
export const settle = (t: Tile): Tile => ({ ...t, x: clamp(t.x, -t.w / 2, 1 - t.w / 2), y: clamp(t.y, -t.h / 2, BOARD - t.h / 2) })
export const scaled = (t: Tile, k: number): Tile => {
  const by = clamp(k, 0.12 / Math.min(t.w, t.h), 0.92 / Math.max(t.w, t.h))
  return settle({ ...t, x: t.x + (t.w * (1 - by)) / 2, y: t.y + (t.h * (1 - by)) / 2, w: t.w * by, h: t.h * by })
}
export const without = (mood: Mood, ref: string): Mood => ({ tiles: mood.tiles.filter((t) => t.ref !== ref), hidden: [...new Set([...mood.hidden, ref])] })

/** The board as one picture, for the PDF. */
export function moodSvg(design: Design): string {
  const list = faces(design)
  const S = 1000
  const body = tiles(design, list).map((t) => {
    const f = list.find((x) => x.ref === t.ref)!
    const [x, y, w, h] = [t.x, t.y, t.w, t.h].map((v) => Math.round(v * S)) as [number, number, number, number]
    const strip = f.title ? 46 : 0
    const how = f.fill ? 'xMidYMid slice' : 'xMidYMid meet'
    const inner = f.image ? `<image href="${escape(f.image)}" width="${w}" height="${h - strip}" preserveAspectRatio="${how}"/>` : f.drawing ? toSvg(f.drawing).replace('<svg ', `<svg width="${w}" height="${h - strip}" preserveAspectRatio="${how}" `) : ''
    const size = Math.min(19, (w - 20) / (f.title.length * 0.55 + 0.1))
    return `<svg x="${x}" y="${y}" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="#ffffff"/>${inner}${strip ? `<rect y="${h - strip}" width="${w}" height="${strip}" fill="#ffffff"/><text x="10" y="${h - 26}" font-size="${size.toFixed(1)}" fill="#1c2a1d" font-family="Helvetica, Arial, sans-serif">${escape(f.title)}</text><text x="10" y="${h - 9}" font-size="13" fill="#5d675d" font-family="Helvetica, Arial, sans-serif">${escape(f.note)}</text>` : ''}<rect width="${w}" height="${h}" fill="none" stroke="#c9cfc4" stroke-width="2"/></svg>`
  })
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${S} ${S * BOARD}"><rect width="${S}" height="${S * BOARD}" fill="#e6e2d6"/>${body.join('')}</svg>`
}

/** What a saved alternative keeps: finishes and the board, but never the layout. */
export const snapshot = (design: Design, id: string, name: string): Option => ({ id, name, finish: design.finish, own: Object.fromEntries(design.items.filter((i) => i.own).map((i) => [i.id, i.own!])), ...(design.mood ? { mood: design.mood } : null) })
/** The kitchen as it is now, in the finishes of a saved alternative. */
export function withOption(design: Design, option: Option): Design {
  const items = design.items.map((i) => { const { own: _, ...rest } = i; return option.own[i.id] ? { ...rest, own: option.own[i.id]! } : rest })
  return { ...design, items, finish: option.finish, mood: option.mood }
}
export const sameFinishes = (design: Design, option: Option) => JSON.stringify([design.finish, snapshot(design, '', '').own]) === JSON.stringify([option.finish, Object.fromEntries(Object.entries(option.own).filter(([id]) => design.items.some((i) => i.id === id)))])
/** The main materials, to compare at a glance. */
export const strip = (finish: Finish) => (['lower', 'upper', 'worktop', 'splashback'] as const).map((s) => ({ key: s, name: materialOf(finish, finish[s]).name, color: materialOf(finish, finish[s]).color }))
