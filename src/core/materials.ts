import { catalogue, specOf, type ItemKind } from './catalog'
import { EGGER, PAIRINGS } from './egger'
import type { Design } from './layout'
import type { Market } from './units'

/** A product a decor comes as. Sizes in mm, from Egger's Worktops brochure. */
interface Family {
  name: string
  for: 'front' | 'worktop' | 'splashback'
  thick?: number
}
export const FAMILIES = {
  b: { name: 'Decorative board', for: 'front' },
  m: { name: 'PerfectSense Matt board', for: 'front' },
  n: { name: 'PerfectSense Premium Matt MDF', for: 'front' },
  g: { name: 'PerfectSense Premium Gloss MDF', for: 'front' },
  a: { name: 'PerfectSense Ambiance MDF', for: 'front' },
  P: { name: 'Postforming worktop', for: 'worktop', thick: 38 },
  S: { name: 'Square edged worktop', for: 'worktop', thick: 20 },
  F: { name: 'Feelwood square edged worktop', for: 'worktop', thick: 38 },
  M: { name: 'PerfectSense Matt square edged worktop', for: 'worktop', thick: 38 },
  A: { name: 'PerfectSense Ambiance square edged worktop', for: 'worktop', thick: 20 },
  K: { name: 'Compact laminate worktop, black core', for: 'worktop', thick: 12 },
  C: { name: 'Compact laminate worktop, coloured core', for: 'worktop', thick: 12 },
  s: { name: 'Matching splashback', for: 'splashback', thick: 8 },
} satisfies Record<string, Family>
export type FamilyKey = keyof typeof FAMILIES
export const familyLabel = (key: FamilyKey) => {
  const f: Family = FAMILIES[key]
  return f.thick ? `${f.name}, ${f.thick} mm` : f.name
}
/** Every Egger worktop model and splashback comes in this length, in mm. A longer run needs a join. */
export const WORKTOP_LENGTH = 4100

const BROCHURES = { c: 'Egger Decorative Collection 26+', w: 'Egger Worktops 26+', p: 'Egger PerfectSense 26+' }
/** One Egger decor in one surface texture. The same decor in another texture is a different finish. */
export interface Decor {
  /** Code and texture together, as in H3303:ST10. */
  id: string
  code: string
  texture: string
  /** The code when Egger's brochure prints no name. */
  name: string
  type: 'Wood' | 'Colour' | 'Stone and metal'
  /** Preview colour sampled from the brochure. A guide on screen, not a match. */
  color: string
  families: FamilyKey[]
  /** Where Egger's brochures show it as a board, and as a worktop. */
  pages: [string, string]
  link: string | null
}
const TYPES = { W: 'Wood', C: 'Colour', S: 'Stone and metal' } as const
export const DECORS: Decor[] = EGGER.trim().split('\n').map((line) => {
  const [id, name, type, color, families, page, link] = line.split('|') as [string, string, keyof typeof TYPES, string, string, string, string]
  const [code, texture] = id.split(':') as [string, string]
  return { id, code, texture, name: name || `${code} ${texture}`, type: TYPES[type], color, families: [...families] as FamilyKey[], pages: page.split(',').map((p) => (p ? `${BROCHURES[p[0] as keyof typeof BROCHURES]}, PDF p. ${p.slice(1)}` : '')) as [string, string], link: link || null }
})
/** The boards the studio's supplier had on its website on 27 December 2026. Stock is not confirmed for these or any other. */
const SHORT_LIST = ['H1225:ST12', 'H3165:ST12', 'H1910:ST9', 'H1715:ST12', 'H3303:ST10', 'H1636:ST12', 'H1113:ST10', 'H3734:ST9', 'H1303:ST12', 'H3133:ST12', 'H1313:ST10', 'H2033:ST10', 'H1307:ST19', 'W980:ST7', 'U115:ST9', 'U788:ST9', 'U604:ST9', 'U502:ST9', 'U335:ST9', 'U963:ST9', 'U999:ST19', 'F800:ST9', 'F323:ST20', 'F205:ST9']
const BY_ID = new Map(DECORS.map((x) => [x.id, x]))
/** Kitchens saved or shared before textures were kept hold only the code. */
export const fullId = (id: string) => (id.includes(':') ? id : (SHORT_LIST.find((x) => x.startsWith(`${id}:`)) ?? id))
export const isDecor = (id: string) => BY_ID.has(id)
export const decor = (id: string): Decor => BY_ID.get(fullId(id)) ?? BY_ID.get('W980:ST7')!
export const decorLabel = (id: string) => {
  const d = decor(id)
  return d.name.startsWith(d.code) ? d.name : `${d.code} ${d.texture} ${d.name}`
}
/** Egger's own page for a decor, with a true picture and samples. Null where the address is not known. */
export const decorPage = ({ code, texture, link }: Decor) =>
  /^ST\d+$/.test(texture) ? `https://www.egger.com/en/furniture-interior-design/decors/${code}_${texture.slice(2)}` : link ? `https://products.egger.link/${link}` : null

/** The parts of a kitchen that get a finish of their own. */
export type Slot = 'lower' | 'island' | 'upper' | 'tall' | 'worktop' | 'splashback'
export const SLOTS: Record<Slot, string> = { lower: 'Base cabinets', island: 'Island', upper: 'Wall cabinets', tall: 'Tall cabinets', worktop: 'Worktop', splashback: 'Splashback' }
export const SLOT_KEYS = Object.keys(SLOTS) as Slot[]
/** The parts this kitchen has. An island or tall cabinets count only once there is one. */
export const slotsIn = (items: { kind: ItemKind }[]) => SLOT_KEYS.filter((s) => (s === 'island' ? items.some((i) => i.kind === 'island') : s === 'tall' ? items.some((i) => i.kind === 'larder') : true))
/** The part of the kitchen a cabinet's fronts belong to. Steel appliances have none. */
export const slotOf = (kind: ItemKind, market: Market): Slot | null =>
  kind === 'fridge' || kind === 'hood' || (kind === 'hob' && market === 'US') ? null : kind === 'wall' ? 'upper' : kind === 'larder' ? 'tall' : kind === 'island' ? 'island' : 'lower'
const purpose = (slot: Slot): Family['for'] => (slot === 'worktop' || slot === 'splashback' ? slot : 'front')
/** The products a decor comes as for this part, the usual one first. Empty when Egger does not make it for that. */
export const familiesFor = (slot: Slot, id: string) => decor(id).families.filter((f) => FAMILIES[f].for === purpose(slot))
export const sourceOf = (slot: Slot, id: string) => decor(id).pages[purpose(slot) === 'front' ? 0 : 1] || decor(id).pages.find(Boolean)!
const FOR = Object.fromEntries(SLOT_KEYS.map((s) => [s, DECORS.filter((x) => x.families.some((f) => FAMILIES[f].for === purpose(s)))])) as Record<Slot, Decor[]>
export const slotDecors = (slot: Slot, all = true) => (all ? FOR[slot] : FOR[slot].filter((x) => SHORT_LIST.includes(x.id)))
export const shortList = () => DECORS.filter((x) => SHORT_LIST.includes(x.id))
/** Every word must appear in the name, code, texture or type. */
export function search(list: Decor[], text: string) {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean)
  return list.filter((x) => words.every((w) => `${x.name} ${x.code} ${x.texture} ${x.type}`.toLowerCase().includes(w)))
}

export type DrawerKey = 'tandem' | 'movento' | 'merivobox' | 'legrabox'
export type HingeKey = 'clip-blumotion' | 'clip' | 'modul'
export type LiftKey = 'doors' | 'hk-top' | 'hk-s' | 'hk-xs' | 'hki' | 'hf-top' | 'hl-top' | 'hs-top'
interface Option<K> {
  key: K
  name: string
  note: string
  /** Blum's configurator web code for the usual use, and its page in the 2024/2025 catalogue PDF. */
  blum?: [string, number]
  /** The same with TIP-ON, for fronts without handles. */
  tipOn?: [string, number]
}
export const DRAWERS: Option<DrawerKey>[] = [
  { key: 'tandem', name: 'TANDEM', note: 'Hidden runners, soft-close. Holds up to 30 kg.', blum: ['DQD1XA', 438], tipOn: ['DQEEHC', 516] },
  { key: 'movento', name: 'MOVENTO', note: 'Hidden runners for heavier drawers: 40 kg or 70 kg.', blum: ['DQCZ3Y', 416], tipOn: ['DQCZTA', 514] },
  { key: 'merivobox', name: 'MERIVOBOX', note: 'Metal-sided drawer: 40 kg or 70 kg.', blum: ['DQJ19A', 260] },
  { key: 'legrabox', name: 'LEGRABOX', note: 'Slim metal-sided drawer, soft-close. Holds up to 70 kg.', blum: ['DQBN9A', 206] },
]
export const HINGES: Option<HingeKey>[] = [
  { key: 'clip-blumotion', name: 'CLIP top BLUMOTION', note: 'Soft-close built into the hinge.', blum: ['DQDELA', 80] },
  { key: 'clip', name: 'CLIP top', note: 'Without soft-close.', blum: ['DQDELA', 80] },
  { key: 'modul', name: 'MODUL', note: 'A simpler hinge. Ask us how it compares.', blum: ['DQE3XA', 168] },
]
/** `height` is the cabinet height range in Blum's 2024/2025 catalogue, in mm. */
export const LIFTS: (Option<LiftKey> & { height: [number, number] })[] = [
  { key: 'doors', name: 'Hinged doors', note: 'Doors that open to the side.', height: [0, 9999] },
  { key: 'hf-top', name: 'AVENTOS HF top', note: 'The front folds in half as it lifts.', height: [480, 1200], blum: ['DQDXLC', 26] },
  { key: 'hk-top', name: 'AVENTOS HK top', note: 'One front that lifts up.', height: [205, 600], blum: ['DQHFJY', 50] },
  { key: 'hk-s', name: 'AVENTOS HK-S', note: 'For small, light fronts.', height: [0, 600], blum: ['DQDD6M', 60] },
  { key: 'hk-xs', name: 'AVENTOS HK-XS', note: 'For shallow cabinets.', height: [240, 600], blum: ['DQDDVY', 66] },
  { key: 'hki', name: 'AVENTOS HKi', note: 'Built into the cabinet side.', height: [0, 600], blum: ['DQDW6P', 18] },
  { key: 'hl-top', name: 'AVENTOS HL top', note: 'The front rises straight up.', height: [300, 580], blum: ['DQE0EP', 44] },
  { key: 'hs-top', name: 'AVENTOS HS top', note: 'One large front that swings up and over. Needs free space above.', height: [350, 800], blum: ['DQDZPC', 38] },
]
/** Lifts whose published height range covers this market's wall cabinets. */
export const liftsFor = (market: Market) => {
  const height = catalogue(market).wall.height
  return LIFTS.filter((l) => height >= l.height[0] && height <= l.height[1])
}
/** Narrower wall cabinets keep a hinged door. */
const LIFT_MIN_WIDTH = 600

export interface Finish extends Record<Slot, string> {
  /** The product chosen for each part, such as which worktop model. */
  made: Record<Slot, FamilyKey>
  /** The palette it started from, or null once changed. */
  preset: string | null
  /** Push fronts have no handles and use Blum TIP-ON. */
  opening: 'handles' | 'push'
  drawers: DrawerKey
  hinges: HingeKey
  lift: LiftKey
}
export interface Preset extends Record<Slot, string> {
  key: string
  name: string
  mood: string
}
/** Tall cabinets start like the wall cabinets, and the island like the base cabinets. */
const preset = (key: string, name: string, mood: string, [lower, upper, worktop, splashback]: [string, string, string, string]): Preset => ({ key, name, mood, lower, island: lower, upper, tall: upper, worktop, splashback })
/** Keys match those saved by earlier versions of the app. */
export const PRESETS: Preset[] = [
  preset('forest-oak', 'Reed + Oak', 'Soft green, natural oak and pale marble.', ['U604:ST9', 'H3303:ST10', 'F800:ST9', 'F800:ST9']),
  preset('warm-minimal', 'Warm Minimal', 'Beige and light oak, nothing on show.', ['U115:ST9', 'H3165:ST12', 'F800:ST9', 'F800:ST9']),
  preset('clay-limewash', 'Clay + Walnut', 'Earthy red with warm walnut.', ['U335:ST9', 'H3734:ST9', 'F800:ST9', 'F800:ST9']),
  preset('coastal-linen', 'Coastal Linen', 'Misty blue, white and pale stone.', ['U502:ST9', 'W980:ST7', 'F800:ST9', 'F800:ST9']),
  preset('lagos-terrazzo', 'Stone + Grey Oak', 'Dark stone, grey oak and cool grey.', ['H1313:ST10', 'U788:ST9', 'F205:ST9', 'F205:ST9']),
  preset('ink-brass', 'Ink + Walnut', 'Black joinery and deep walnut.', ['U999:ST19', 'H1307:ST19', 'F800:ST9', 'F800:ST9']),
]
const usual = (boards: Record<Slot, string>, made: Partial<Record<Slot, string>> = {}) =>
  Object.fromEntries(SLOT_KEYS.map((s) => {
    const can = familiesFor(s, boards[s])
    // An older kitchen may use a board in a place Egger does not offer it for. Keep it, and leave the product to the studio.
    return [s, can.find((f) => f === made[s]) ?? can[0] ?? decor(boards[s]).families[0]!]
  })) as Record<Slot, FamilyKey>
export function presetFinish(key: string, from?: Finish): Finish {
  const { name: _, mood: __, key: chosen, ...boards } = PRESETS.find((p) => p.key === key) ?? PRESETS[0]!
  const fittings = from ? { opening: from.opening, drawers: from.drawers, hinges: from.hinges, lift: from.lift } : { opening: 'handles' as const, drawers: 'tandem' as const, hinges: 'clip-blumotion' as const, lift: 'doors' as const }
  return { ...fittings, ...boards, preset: chosen, made: usual(boards) }
}
/** Reads a finish saved by any version: adds textures, the newer parts and the products. */
export function upgradeFinish(old: Omit<Finish, 'made' | 'tall' | 'island'> & Partial<Finish>): Finish {
  const boards = Object.fromEntries(SLOT_KEYS.map((s) => [s, fullId(old[s] ?? (s === 'tall' ? old.upper : old.lower))])) as Record<Slot, string>
  return { ...old, ...boards, made: usual(boards, old.made) }
}
export const withBoard = (finish: Finish, slot: Slot, id: string, family?: FamilyKey): Finish => {
  const boards = { ...finish, [slot]: id }
  return { ...boards, made: { ...finish.made, [slot]: usual(boards, { [slot]: family })[slot] }, preset: finish[slot] === id ? finish.preset : null }
}
/** What was chosen, as one value to compare. A worktop in another model is another choice. */
export const choice = (finish: Finish, key: Slot | 'opening' | 'drawers' | 'hinges' | 'lift') => (key in SLOTS ? `${finish[key]} ${finish.made[key as Slot]}` : finish[key])
/** Boards that Egger shows with the current worktop, or worktops it shows with the current cabinets. */
export function pairs(finish: Finish, slot: Slot): Decor[] {
  if (slot === 'splashback') return familiesFor(slot, finish.worktop).length ? [decor(finish.worktop)] : []
  if (slot !== 'worktop') return (PAIRINGS[finish.worktop]?.split(' ') ?? []).filter((id) => familiesFor(slot, id).length).map(decor)
  return Object.keys(PAIRINGS).filter((id) => familiesFor(slot, id).length && PAIRINGS[id]!.split(' ').some((c) => c === finish.lower || c === finish.upper)).map(decor)
}
export const finishName = (f: Finish) => PRESETS.find((p) => p.key === f.preset)?.name ?? 'Your own mix'

/** TIP-ON pushes the door open, so it needs a hinge without soft-close. */
export const hingeFor = (f: Finish): HingeKey => (f.opening === 'push' ? 'clip' : f.hinges)
export const doorsAcross = (width: number) => Math.max(1, Math.round(width / 480))
/** The usual planning count. The final number depends on the weight of the door. */
const hingesPerDoor = (height: number) => (height <= 900 ? 2 : height <= 1600 ? 3 : height <= 2000 ? 4 : 5)

export interface Materials {
  /** Finished area in square metres, before cutting waste. */
  boards: { id: string; use: string; area: number }[]
  fittings: { name: string; count: number; unit: string }[]
}

/** What the design needs from the supplier. An estimate for pricing, not a cutting list. */
export function materials(design: Design): Materials {
  const { market, items, finish } = design
  const spec = catalogue(market)
  const plinth = market === 'US' ? 114 : 150
  const area = { lower: 0, island: 0, upper: 0, tall: 0, splashback: 0, carcass: 0 }
  let [hinges, drawers, lifts] = [0, 0, 0]
  const lift = liftsFor(market).some((l) => l.key === finish.lift) ? finish.lift : 'doors'
  for (const item of items) {
    const { kind, width } = item
    const { depth, height, group, worktop } = specOf(market, item)
    const front = group === 'Wall' ? height : height - plinth - (worktop ? 30 : 0)
    if (worktop && group === 'Base') area.splashback += width * (spec.wall.z - spec.base.height)
    if (kind === 'hob' || kind === 'fridge' || kind === 'hood') continue
    area[kind === 'island' ? 'island' : group === 'Wall' ? 'upper' : group === 'Tall' ? 'tall' : 'lower'] += width * front
    if (kind === 'dishwasher') continue
    // Two sides, then top, bottom and shelves.
    area.carcass += 2 * front * depth + (kind === 'larder' ? 6 : kind === 'wall' ? 4 : 2) * width * depth
    if (kind === 'island') area.island += (width + 2 * depth) * front
    if (kind === 'drawers') drawers += 3
    else if (kind === 'wall' && lift !== 'doors' && width >= LIFT_MIN_WIDTH) lifts++
    else hinges += doorsAcross(width) * hingesPerDoor(front)
  }
  const board = (id: string, use: string, mm: number) => ({ id, use, area: mm / 1e6 })
  const hinge = HINGES.find((h) => h.key === hingeFor(finish))!
  return {
    boards: [
      board(finish.lower, 'Base cabinet fronts', area.lower),
      board(finish.island, 'Island fronts and sides', area.island),
      board(finish.upper, 'Wall cabinet fronts', area.upper),
      board(finish.tall, 'Tall cabinet fronts', area.tall),
      board(finish.splashback, 'Splashback', area.splashback),
      board('W980:ST7', 'Inside the cabinets', area.carcass),
    ].filter((b) => b.area > 0),
    fittings: [
      { name: `Blum ${hinge.name} hinges`, count: hinges, unit: '' },
      { name: `Blum ${DRAWERS.find((x) => x.key === finish.drawers)!.name} drawers`, count: drawers, unit: '' },
      { name: `Blum ${LIFTS.find((l) => l.key === lift)!.name} lifts`, count: lifts, unit: ' sets' },
    ].filter((f) => f.count > 0),
  }
}

/** The Blum families this kitchen uses, with where to find each one. Exact part numbers depend on the final fronts. */
export function fittings({ items, market, finish }: Design): { use: string; name: string; code: [string, number] | null }[] {
  const has = (...kinds: ItemKind[]) => items.some((i) => kinds.includes(i.kind))
  const push = finish.opening === 'push'
  const drawer = DRAWERS.find((x) => x.key === finish.drawers)!
  const hinge = HINGES.find((x) => x.key === hingeFor(finish))!
  const lift = has('wall') ? liftsFor(market).find((l) => l.key === finish.lift && l.key !== 'doors') : undefined
  return [
    ...(has('drawers') ? [{ use: 'Drawers', name: drawer.name + (push ? ' with TIP-ON' : ''), code: (push ? drawer.tipOn : drawer.blum) ?? null }] : []),
    ...(has('base', 'sink', 'wall', 'larder', 'island') ? [{ use: 'Door hinges', name: hinge.name, code: hinge.blum ?? null }] : []),
    ...(lift ? [{ use: 'Wall cabinet lifts', name: lift.name, code: lift.blum ?? null }] : []),
  ]
}
