import { catalogue, specOf, type ItemKind } from './catalog'
import { EGGER, PAIRINGS } from './egger'
import type { Design, Item } from './layout'
import { PULLS, pullLabel } from './pulls'
import { walls } from './room'
import { STONE } from './stone'
import type { Market } from './units'

/** A product a decor comes as. Sizes in mm, from Egger's Worktops brochure. */
interface Family {
  name: string
  for: 'front' | 'worktop' | 'splashback' | 'any'
  thick?: number
  /** The deepest it is sold, in mm. */
  deep?: number
}
export const FAMILIES = {
  b: { name: 'Decorative board', for: 'front' },
  m: { name: 'PerfectSense Matt board', for: 'front' },
  n: { name: 'PerfectSense Premium Matt MDF', for: 'front' },
  g: { name: 'PerfectSense Premium Gloss MDF', for: 'front' },
  a: { name: 'PerfectSense Ambiance MDF', for: 'front' },
  P: { name: 'Postforming worktop', for: 'worktop', thick: 38, deep: 1200 },
  S: { name: 'Square edged worktop', for: 'worktop', thick: 20, deep: 1200 },
  F: { name: 'Feelwood square edged worktop', for: 'worktop', thick: 38, deep: 1200 },
  M: { name: 'PerfectSense Matt square edged worktop', for: 'worktop', thick: 38, deep: 1200 },
  A: { name: 'PerfectSense Ambiance square edged worktop', for: 'worktop', thick: 20, deep: 1200 },
  K: { name: 'Compact laminate worktop, black core', for: 'worktop', thick: 12, deep: 1300 },
  C: { name: 'Compact laminate worktop, coloured core', for: 'worktop', thick: 12, deep: 920 },
  s: { name: 'Matching splashback', for: 'splashback', thick: 8 },
  q: { name: 'Stone worktop, thickness to be confirmed', for: 'worktop' },
  x: { name: 'Your own choice, to be checked', for: 'any' },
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
  brand: string
  /** Only named in a design catalogue: its maker's sizes and a supplier are still to be found. */
  reference?: true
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
  return { id, code, texture, name: name || `${code} ${texture}`, type: TYPES[type], brand: 'Egger', color, families: [...families] as FamilyKey[], pages: page.split(',').map((p) => (p ? `${BROCHURES[p[0] as keyof typeof BROCHURES]}, PDF p. ${p.slice(1)}` : '')) as [string, string], link: link || null }
})
/** Stone worktops the catalogue pack names as design references. */
export const STONES: Decor[] = STONE.trim().split('\n').map((line) => {
  const [id, brand, name, color, page] = line.split('|') as [string, string, string, string, string]
  return { id, code: '', texture: '', name, type: 'Stone and metal', brand, reference: true, color, families: ['q'], pages: ['', `Freedom designer catalogue, PDF p. ${page}`], link: null }
})
/** The boards the studio's supplier had on its website on 27 December 2026. Stock is not confirmed for these or any other. */
const SHORT_LIST = ['H1225:ST12', 'H3165:ST12', 'H1910:ST9', 'H1715:ST12', 'H3303:ST10', 'H1636:ST12', 'H1113:ST10', 'H3734:ST9', 'H1303:ST12', 'H3133:ST12', 'H1313:ST10', 'H2033:ST10', 'H1307:ST19', 'W980:ST7', 'U115:ST9', 'U788:ST9', 'U604:ST9', 'U502:ST9', 'U335:ST9', 'U963:ST9', 'U999:ST19', 'F800:ST9', 'F323:ST20', 'F205:ST9']
const BY_ID = new Map([...DECORS, ...STONES].map((x) => [x.id, x]))
/** Kitchens saved or shared before textures were kept hold only the code. */
export const fullId = (id: string) => (id.includes(':') ? id : (SHORT_LIST.find((x) => x.startsWith(`${id}:`)) ?? id))
export const isDecor = (id: string) => BY_ID.has(id)
export const decor = (id: string): Decor => BY_ID.get(fullId(id)) ?? BY_ID.get('W980:ST7')!
export const decorLabel = (id: string) => labelOf(decor(id))
export const labelOf = (d: Decor) => {
  if (!d.code) return d.brand === OWN ? d.name : `${d.brand} ${d.name}`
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
const FOR = Object.fromEntries(SLOT_KEYS.map((s) => [s, [...DECORS, ...STONES].filter((x) => x.families.some((f) => FAMILIES[f].for === purpose(s)))])) as Record<Slot, Decor[]>
export const slotDecors = (slot: Slot, all = true) => (all ? FOR[slot] : FOR[slot].filter((x) => SHORT_LIST.includes(x.id)))
export const shortList = () => DECORS.filter((x) => SHORT_LIST.includes(x.id))
/** Every word must appear in the maker, name, decor code, finish code or type. */
export function search(list: Decor[], text: string) {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean)
  return list.filter((x) => words.every((w) => `${x.brand} ${x.name} ${x.code} ${x.texture} ${x.type}`.toLowerCase().includes(w)))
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

/** Something the person chose that the catalogue does not have. Its colour is only for the drawings. */
export interface Custom {
  id: string
  category: Category
  name: string
  color: string
  /** Worktops only, in mm. */
  thick?: number
  link?: string
  /** A small picture, kept on this device and never put in a link. */
  image?: string
}
export const CATEGORIES = { front: 'Cabinet front', worktop: 'Worktop', splashback: 'Splashback', pull: 'Handle or knob', sink: 'Sink', tap: 'Tap', appliance: 'Appliance', light: 'Lighting', floor: 'Flooring', paint: 'Wall paint', other: 'Something else' } as const
export type Category = keyof typeof CATEGORIES
/** These belong to a surface. The rest are chosen once for the whole kitchen. */
export const isPart = (c: Category): c is Part => c === 'front' || c === 'worktop' || c === 'splashback' || c === 'pull'
const OWN = 'Your own choice'

/** The surfaces of a cabinet that can have a finish of their own. */
export type Part = 'front' | 'worktop' | 'splashback' | 'pull'
export const PARTS: Record<Part, string> = { front: 'Cabinet front', worktop: 'Worktop', splashback: 'Splashback', pull: 'Handles' }
export type Fitting = 'drawers' | 'hinges' | 'lift'
/** One Blum application and the measurements given for it. */
export interface Fit {
  code: string
  thick?: number
  weight?: number
  load?: number
  length?: number
  overlay?: 'full' | 'half' | 'inset'
  parts?: string[]
  /** The person confirmed it with these measurements. */
  ok?: true
}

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
  /** Handle style and metal, as in "bar brass", or a choice of the person's own. */
  pull?: string
  customs?: Custom[]
  fit?: Partial<Record<Fitting, Fit>>
}
export interface Preset extends Record<Slot, string> {
  key: string
  name: string
  mood: string
  pull?: string
}
/** Tall cabinets start like the wall cabinets, and the island like the base cabinets. */
export const preset = (key: string, name: string, mood: string, [lower, upper, worktop, splashback]: [string, string, string, string]): Preset => ({ key, name, mood, lower, island: lower, upper, tall: upper, worktop, splashback })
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
    if (isCustom(boards[s])) return [s, 'x']
    const can = familiesFor(s, boards[s])
    // An older kitchen may use a board in a place Egger does not offer it for. Keep it, and leave the product to the studio.
    return [s, can.find((f) => f === made[s]) ?? can[0] ?? decor(boards[s]).families[0]!]
  })) as Record<Slot, FamilyKey>
/** Whole kitchen looks, each with its own handles. */
export const LOOK_PALETTES: Preset[] = [
  { ...preset('harmattan', 'Harmattan', 'Warm oak, sand and limestone.', ['H3303:ST10', 'U156:ST9', 'F661:ST76', 'F661:ST76']), pull: 'edge bronze' },
  { ...preset('olive-grove', 'Olive Grove', 'Walnut, olive and pale marble.', ['U640:ST9', 'H3734:ST9', 'F108:ST9', 'F108:ST9']), island: 'H3734:ST9', pull: 'knob brass' },
  { ...preset('first-light', 'First Light', 'Light timber and warm white.', ['H3165:ST12', 'W1200:ST9', 'F229:ST75', 'F229:ST75']), pull: 'slim steel' },
]
export const PALETTES = [...PRESETS, ...LOOK_PALETTES]
/** A palette covers every surface. Fittings and the person's own items stay as they were. */
export function presetFinish(key: string, from?: Finish): Finish {
  const { name: _, mood: __, key: chosen, ...boards } = PALETTES.find((p) => p.key === key) ?? PRESETS[0]!
  const fittings = from ? { opening: from.opening, drawers: from.drawers, hinges: from.hinges, lift: from.lift, ...(from.pull ? { pull: from.pull } : null), ...(from.customs ? { customs: from.customs } : null), ...(from.fit ? { fit: from.fit } : null) } : { opening: 'handles' as const, drawers: 'tandem' as const, hinges: 'clip-blumotion' as const, lift: 'doors' as const }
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
export type ChoiceKey = Slot | 'opening' | Fitting | `own:${Part}:${string}` | `custom:${string}`
/** What was chosen, as one value to compare. A worktop in another model is another choice. */
export function choice(finish: Finish, key: ChoiceKey): string {
  if (key.startsWith('own:')) return key.slice(key.indexOf(':', 4) + 1)
  if (key.startsWith('custom:')) {
    const c = finish.customs?.find((x) => x.id === key)
    return c ? `${c.name} ${c.link ?? ''}` : ''
  }
  if (key in SLOTS) return `${finish[key as Slot]} ${finish.made[key as Slot]}`
  if (key === 'opening') return finish.opening === 'handles' && finish.pull ? `handles ${finish.pull}` : finish.opening
  const fit = finish.fit?.[key as Fitting]
  return fit ? `${finish[key as Fitting]} ${JSON.stringify(fit)}` : finish[key as Fitting]
}

export const isCustom = (id: string) => id.startsWith('custom:')
/** A board, worktop or the person's own choice, all in one form. */
export function materialOf(finish: Finish, id: string): Decor {
  const own = isCustom(id) ? finish.customs?.find((c) => c.id === id) : undefined
  return own ? { id, code: '', texture: '', name: own.name, type: 'Colour', brand: OWN, color: own.color, families: ['x'], pages: ['', ''], link: null } : decor(id)
}
/** A finish as it is stored on a cabinet: the board and the product it comes as. */
export const parseValue = (value: string) => {
  const [id, family] = value.split(' ') as [string, FamilyKey]
  return { id, family }
}
/** How thick a worktop is. Undefined where its maker still has to say. */
export function thicknessOf(finish: Finish, value: string): number | undefined {
  const { id, family } = parseValue(value)
  return isCustom(id) ? finish.customs?.find((c) => c.id === id)?.thick : (FAMILIES[family] as Family | undefined)?.thick
}
export function valueLabel(finish: Finish, part: Part, value: string): { name: string; note: string; color: string } {
  if (part === 'pull' && !isCustom(value)) return { name: pullLabel(value), note: 'Style and colour. The maker is still to be chosen.', color: PULLS.metal(value) }
  const { id, family } = parseValue(value)
  const d = materialOf(finish, id)
  if (isCustom(id)) {
    const thick = part === 'worktop' ? thicknessOf(finish, value) : 0
    return { name: d.name, note: `Your own choice${part === 'worktop' ? (thick ? `, ${thick} mm` : ', thickness to be confirmed') : ''}`, color: d.color }
  }
  return { name: d.name, note: `${[d.brand, d.code, d.texture].filter(Boolean).join(' ')}, ${familyLabel(family).replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase()).replace(/^perfectSense/, 'PerfectSense')}`, color: d.color }
}

/** The zone a cabinet's surface takes its finish from. Null when the cabinet has no such surface. */
export function zoneOf(part: Part, kind: ItemKind, market: Market): Slot | 'pull' | null {
  const spec = catalogue(market)[kind]
  if (part === 'front') return slotOf(kind, market)
  if (part === 'pull') return slotOf(kind, market) ? 'pull' : null
  // A freestanding US range has its own top, but the wall behind it is still covered.
  if (!spec.worktop || (part === 'worktop' && kind === 'hob' && market === 'US')) return null
  return part === 'worktop' ? 'worktop' : spec.group === 'Base' ? 'splashback' : null
}
export const zoneValue = (finish: Finish, zone: Slot | 'pull') => (zone === 'pull' ? (finish.pull ?? PULLS.first) : choice(finish, zone))
/** What a cabinet's surface is made of: its own finish, or the one its zone has. */
export function valueOn(finish: Finish, item: Pick<Item, 'kind' | 'own'>, part: Part, market: Market): string | null {
  const zone = zoneOf(part, item.kind, market)
  return zone && (item.own?.[part] ?? zoneValue(finish, zone))
}
/** Boards that Egger shows with the current worktop, or worktops it shows with the current cabinets. */
export function pairs(finish: Finish, slot: Slot): Decor[] {
  if (slot === 'splashback') return familiesFor(slot, finish.worktop).length ? [decor(finish.worktop)] : []
  if (slot !== 'worktop') return (PAIRINGS[finish.worktop]?.split(' ') ?? []).filter((id) => familiesFor(slot, id).length).map(decor)
  return Object.keys(PAIRINGS).filter((id) => familiesFor(slot, id).length && PAIRINGS[id]!.split(' ').some((c) => c === finish.lower || c === finish.upper)).map(decor)
}
export const finishName = (f: Finish) => PALETTES.find((p) => p.key === f.preset)?.name ?? 'Your own mix'

/** TIP-ON pushes the door open, so it needs a hinge without soft-close. */
export const hingeFor = (f: Finish): HingeKey => (f.opening === 'push' ? 'clip' : f.hinges)
export const doorsAcross = (width: number) => Math.max(1, Math.round(width / 480))
/** The usual planning count. The final number depends on the weight of the door. */
const hingesPerDoor = (height: number) => (height <= 900 ? 2 : height <= 1600 ? 3 : height <= 2000 ? 4 : 5)

export interface Materials {
  /** Finished area in square metres, before cutting waste. */
  boards: { id: string; use: string; area: number; value?: string }[]
  fittings: { name: string; count: number; unit: string }[]
}

/** The splashback behind a cabinet. In a corner it runs on behind the cabinets of the next wall. */
export function splashSpan({ room, items, market }: Pick<Design, 'room' | 'items' | 'market'>, item: Item): [number, number] {
  const spec = catalogue(market)
  const [start, end] = [item.offset, item.offset + item.width]
  if (item.wall === null || item.wall >= room.corners.length) return [start, end]
  const sides = walls(room)
  const n = room.corners.length
  const [before, here, after] = [sides[(item.wall + n - 1) % n]!, sides[item.wall]!, sides[(item.wall + 1) % n]!]
  const reaches = (wall: number, near: (o: Item) => number, gap: number) => items.some((o) => o.wall === wall && spec[o.kind].worktop && near(o) < 20 && gap <= specOf(market, o).depth + 40)
  return [reaches(before.index, (o) => before.length - o.offset - o.width, start) ? 0 : start, reaches(after.index, (o) => o.offset, here.length - end) ? here.length : end]
}
const splashWidth = (design: Design, item: Item) => { const [from, to] = splashSpan(design, item); return to - from }
/** What the design needs from the supplier. An estimate for pricing, not a cutting list. */
export function materials(design: Design): Materials {
  const { market, items, finish } = design
  const spec = catalogue(market)
  const plinth = market === 'US' ? 114 : 150
  const uses = { lower: 'Base cabinet fronts', island: 'Island fronts and sides', upper: 'Wall cabinet fronts', tall: 'Tall cabinet fronts', splashback: 'Splashback' }
  // Boards for the zones come first, then those chosen for single cabinets.
  const area = new Map<string, { slot: keyof typeof uses; value: string; mm: number }>()
  const count = (item: Item, slot: keyof typeof uses, mm: number) => {
    const value = valueOn(finish, item, slot === 'splashback' ? 'splashback' : 'front', market)!
    const row = area.get(`${slot} ${value}`) ?? { slot, value, mm: 0 }
    row.mm += mm
    area.set(`${slot} ${value}`, row)
  }
  let carcass = 0
  let [hinges, drawers, lifts] = [0, 0, 0]
  const lift = liftsFor(market).some((l) => l.key === finish.lift) ? finish.lift : 'doors'
  for (const item of items) {
    const { kind, width } = item
    const { depth, height, group, worktop } = specOf(market, item)
    const front = group === 'Wall' ? height : height - plinth - (worktop ? 30 : 0)
    if (worktop && group === 'Base') count(item, 'splashback', splashWidth(design, item) * (spec.wall.z - spec.base.height))
    if (kind === 'hob' || kind === 'fridge' || kind === 'hood') continue
    count(item, kind === 'island' ? 'island' : group === 'Wall' ? 'upper' : group === 'Tall' ? 'tall' : 'lower', width * front)
    if (kind === 'dishwasher') continue
    // Two sides, then top, bottom and shelves.
    carcass += 2 * front * depth + (kind === 'larder' ? 6 : kind === 'wall' ? 4 : 2) * width * depth
    if (kind === 'island') count(item, 'island', (width + 2 * depth) * front)
    if (kind === 'drawers') drawers += 3
    else if (kind === 'wall' && lift !== 'doors' && width >= LIFT_MIN_WIDTH) lifts++
    else hinges += doorsAcross(width) * hingesPerDoor(front)
  }
  const hinge = HINGES.find((h) => h.key === hingeFor(finish))!
  return {
    boards: [
      ...(Object.keys(uses) as (keyof typeof uses)[]).flatMap((slot) => [...area.values()].filter((r) => r.slot === slot).map((r) => ({ id: parseValue(r.value).id, use: uses[slot], area: r.mm / 1e6, value: r.value }))),
      { id: 'W980:ST7', use: 'Inside the cabinets', area: carcass / 1e6 },
    ].filter((b) => b.area > 0),
    fittings: [
      { name: `Blum ${hinge.name} hinges`, count: hinges, unit: '' },
      { name: `Blum ${DRAWERS.find((x) => x.key === finish.drawers)!.name} drawers`, count: drawers, unit: '' },
      { name: `Blum ${LIFTS.find((l) => l.key === lift)!.name} lifts`, count: lifts, unit: ' sets' },
    ].filter((f) => f.count > 0),
  }
}

/** The Blum families this kitchen uses, with where to find each one. Exact part numbers depend on the final fronts. */
export function fittings({ items, market, finish }: Pick<Design, 'items' | 'market' | 'finish'>): { use: string; name: string; code: [string, number] | null }[] {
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
