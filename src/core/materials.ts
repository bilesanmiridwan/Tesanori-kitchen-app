import { catalogue } from './catalog'
import type { Design } from './layout'
import type { Market } from './units'

/**
 * Boards and fittings the studio can order: Egger decors and Blum fittings, from its supplier's published range,
 * read 27 December 2026. Codes, textures and sizes were checked against Egger's Decorative Collection 26+ and Blum's
 * 2024/2025 catalogue on 29 December 2026. What the supplier has in stock still needs confirming.
 */
export interface Decor {
  code: string
  /** Egger surface texture, as in H3303 ST10. */
  texture: number
  name: string
  type: 'Wood' | 'Colour' | 'Stone and metal'
  /** Average colour of Egger's own swatch. A guide on screen, not a match. */
  color: string
}
const d = (code: string, texture: number, name: string, type: Decor['type'], color: string): Decor => ({ code, texture, name, type, color })

export const DECORS: Decor[] = [
  d('H1225', 12, 'Trondheim Ash', 'Wood', '#efebe7'),
  d('H3165', 12, 'Light Vicenza Oak', 'Wood', '#d8c0a6'),
  d('H1910', 9, 'Willow Beech', 'Wood', '#d4a874'),
  d('H1715', 12, 'Parona Walnut', 'Wood', '#c49874'),
  d('H3303', 10, 'Natural Hamilton Oak', 'Wood', '#bf9e71'),
  d('H1636', 12, 'Locarno Cherry', 'Wood', '#aa7142'),
  d('H1113', 10, 'Brown Kansas Oak', 'Wood', '#a98663'),
  d('H3734', 9, 'Natural Dijon Walnut', 'Wood', '#8c603a'),
  d('H1303', 12, 'Brown Belmont Oak', 'Wood', '#896e54'),
  d('H3133', 12, 'Truffle Brown Davos Oak', 'Wood', '#866c58'),
  d('H1313', 10, 'Grey Brown Whiteriver Oak', 'Wood', '#7e736c'),
  d('H2033', 10, 'Dark Hunton Oak', 'Wood', '#725235'),
  d('H1307', 19, 'Brown Warmia Walnut', 'Wood', '#61412d'),
  d('W980', 7, 'Platinum White', 'Colour', '#fcf9ec'),
  d('U115', 9, 'Carat Beige', 'Colour', '#efe1c7'),
  d('U788', 9, 'Arctic Grey', 'Colour', '#989391'),
  d('U604', 9, 'Reed Green', 'Colour', '#737d72'),
  d('U502', 9, 'Misty Blue', 'Colour', '#546f84'),
  d('U335', 9, 'Rusty Red', 'Colour', '#8a554d'),
  d('U963', 9, 'Diamond Grey', 'Colour', '#484848'),
  d('U999', 19, 'Black', 'Colour', '#020204'),
  d('F800', 9, 'Crystal Marble', 'Stone and metal', '#eeeae5'),
  d('F323', 20, 'Cobra Bronze', 'Stone and metal', '#886c54'),
  // Egger's swatch for F205 could not be loaded, so this colour is estimated from its description.
  d('F205', 9, 'Anthracite Pietra Grigia', 'Stone and metal', '#4b4846'),
]
export const decor = (code: string): Decor => DECORS.find((x) => x.code === code) ?? DECORS[0]!
export const decorLabel = (code: string) => `${code} ST${decor(code).texture} ${decor(code).name}`
/** Egger's own page for a decor, with a true picture and samples. */
export const decorPage = (code: string) => `https://www.egger.com/en/furniture-interior-design/decors/${code}_${decor(code).texture}`

export type Slot = 'lower' | 'upper' | 'worktop' | 'splashback'
export const SLOTS: Record<Slot, string> = { lower: 'Lower cabinets', upper: 'Wall and tall', worktop: 'Worktop', splashback: 'Splashback' }
/** Made by Egger as 38 mm postformed worktops in this same texture. Its 8 mm splashbacks come in the worktop decors. */
const WORKTOPS = ['W980', 'H3303', 'H1303', 'H3133', 'H1313', 'H2033', 'F800', 'F205']
/** Made as a worktop but not as a furniture board, so not offered for doors. */
const WORKTOP_ONLY = ['F205']
/** Egger worktops and splashbacks come in this length, in mm. A longer run needs a join. */
export const WORKTOP_LENGTH = 4100
export const slotDecors = (slot: Slot) => DECORS.filter((x) => (slot === 'worktop' || slot === 'splashback' ? WORKTOPS.includes(x.code) : !WORKTOP_ONLY.includes(x.code)))

export type DrawerKey = 'tandem' | 'movento' | 'merivobox' | 'legrabox'
export type HingeKey = 'clip-blumotion' | 'clip' | 'modul'
export type LiftKey = 'doors' | 'hk-top' | 'hk-s' | 'hk-xs' | 'hki' | 'hf-top' | 'hl-top' | 'hs-top'
interface Option<K> {
  key: K
  name: string
  note: string
}
export const DRAWERS: Option<DrawerKey>[] = [
  { key: 'tandem', name: 'TANDEM', note: 'Hidden runners, soft-close. Holds up to 30 kg.' },
  { key: 'movento', name: 'MOVENTO', note: 'Hidden runners for heavier drawers: 40 kg or 70 kg.' },
  { key: 'merivobox', name: 'MERIVOBOX', note: 'Metal-sided drawer: 40 kg or 70 kg.' },
  { key: 'legrabox', name: 'LEGRABOX', note: 'Slim metal-sided drawer, soft-close. Holds up to 70 kg.' },
]
export const HINGES: Option<HingeKey>[] = [
  { key: 'clip-blumotion', name: 'CLIP top BLUMOTION', note: 'Soft-close built into the hinge.' },
  { key: 'clip', name: 'CLIP top', note: 'Without soft-close.' },
  { key: 'modul', name: 'MODUL', note: 'A simpler hinge. Ask us how it compares.' },
]
/** `height` is the cabinet height range in Blum's 2024/2025 catalogue, in mm. */
export const LIFTS: (Option<LiftKey> & { height: [number, number] })[] = [
  { key: 'doors', name: 'Hinged doors', note: 'Doors that open to the side.', height: [0, 9999] },
  { key: 'hf-top', name: 'AVENTOS HF top', note: 'The front folds in half as it lifts.', height: [480, 1200] },
  { key: 'hk-top', name: 'AVENTOS HK top', note: 'One front that lifts up.', height: [205, 600] },
  { key: 'hk-s', name: 'AVENTOS HK-S', note: 'For small, light fronts.', height: [0, 600] },
  { key: 'hk-xs', name: 'AVENTOS HK-XS', note: 'For shallow cabinets.', height: [240, 600] },
  { key: 'hki', name: 'AVENTOS HKi', note: 'Built into the cabinet side.', height: [0, 600] },
  { key: 'hl-top', name: 'AVENTOS HL top', note: 'The front rises straight up.', height: [300, 580] },
  { key: 'hs-top', name: 'AVENTOS HS top', note: 'One large front that swings up and over. Needs free space above.', height: [350, 800] },
]
/** Lifts whose published height range covers this market's wall cabinets. */
export const liftsFor = (market: Market) => {
  const height = catalogue(market).wall.height
  return LIFTS.filter((l) => height >= l.height[0] && height <= l.height[1])
}
/** Narrower wall cabinets keep a hinged door. */
const LIFT_MIN_WIDTH = 600

export interface Finish extends Record<Slot, string> {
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
/** Keys match those saved by earlier versions of the app. */
export const PRESETS: Preset[] = [
  { key: 'forest-oak', name: 'Reed + Oak', mood: 'Soft green, natural oak and pale marble.', lower: 'U604', upper: 'H3303', worktop: 'F800', splashback: 'F800' },
  { key: 'warm-minimal', name: 'Warm Minimal', mood: 'Beige and light oak, nothing on show.', lower: 'U115', upper: 'H3165', worktop: 'F800', splashback: 'F800' },
  { key: 'clay-limewash', name: 'Clay + Walnut', mood: 'Earthy red with warm walnut.', lower: 'U335', upper: 'H3734', worktop: 'F800', splashback: 'F800' },
  { key: 'coastal-linen', name: 'Coastal Linen', mood: 'Misty blue, white and pale stone.', lower: 'U502', upper: 'W980', worktop: 'F800', splashback: 'F800' },
  { key: 'lagos-terrazzo', name: 'Stone + Grey Oak', mood: 'Dark stone, grey oak and cool grey.', lower: 'H1313', upper: 'U788', worktop: 'F205', splashback: 'F205' },
  { key: 'ink-brass', name: 'Ink + Walnut', mood: 'Black joinery and deep walnut.', lower: 'U999', upper: 'H1307', worktop: 'F800', splashback: 'F800' },
]
export function presetFinish(key: string, from?: Finish): Finish {
  const { lower, upper, worktop, splashback, key: preset } = PRESETS.find((p) => p.key === key) ?? PRESETS[0]!
  const fittings = from ? { opening: from.opening, drawers: from.drawers, hinges: from.hinges, lift: from.lift } : { opening: 'handles' as const, drawers: 'tandem' as const, hinges: 'clip-blumotion' as const, lift: 'doors' as const }
  return { ...fittings, preset, lower, upper, worktop, splashback }
}
export const finishName = (f: Finish) => PRESETS.find((p) => p.key === f.preset)?.name ?? 'Your own mix'

/** TIP-ON pushes the door open, so it needs a hinge without soft-close. */
export const hingeFor = (f: Finish): HingeKey => (f.opening === 'push' ? 'clip' : f.hinges)
export const doorsAcross = (width: number) => Math.max(1, Math.round(width / 480))
/** The usual planning count. The final number depends on the weight of the door. */
const hingesPerDoor = (height: number) => (height <= 900 ? 2 : height <= 1600 ? 3 : height <= 2000 ? 4 : 5)

export interface Materials {
  /** Finished area in square metres, before cutting waste. */
  boards: { code: string; use: string; area: number }[]
  fittings: { name: string; count: number; unit: string }[]
}

/** What the design needs from the supplier. An estimate for pricing, not a cutting list. */
export function materials(design: Design): Materials {
  const { market, items, finish } = design
  const spec = catalogue(market)
  const plinth = market === 'US' ? 114 : 150
  const area = { lower: 0, upper: 0, splashback: 0, carcass: 0 }
  let [hinges, drawers, lifts] = [0, 0, 0]
  const lift = liftsFor(market).some((l) => l.key === finish.lift) ? finish.lift : 'doors'
  for (const { kind, width } of items) {
    const { depth, height, group, worktop } = spec[kind]
    const front = group === 'Wall' ? height : height - plinth - (worktop ? 30 : 0)
    if (worktop && group === 'Base') area.splashback += width * (spec.wall.z - spec.base.height)
    if (kind === 'hob' || kind === 'fridge' || kind === 'hood') continue
    area[group === 'Wall' || group === 'Tall' ? 'upper' : 'lower'] += width * front
    if (kind === 'dishwasher') continue
    // Two sides, then top, bottom and shelves.
    area.carcass += 2 * front * depth + (kind === 'larder' ? 6 : kind === 'wall' ? 4 : 2) * width * depth
    if (kind === 'island') area.lower += (width + 2 * depth) * front
    if (kind === 'drawers') drawers += 3
    else if (kind === 'wall' && lift !== 'doors' && width >= LIFT_MIN_WIDTH) lifts++
    else hinges += doorsAcross(width) * hingesPerDoor(front)
  }
  const board = (code: string, use: string, mm: number) => ({ code, use, area: mm / 1e6 })
  const hinge = HINGES.find((h) => h.key === hingeFor(finish))!
  return {
    boards: [
      board(finish.lower, 'Lower fronts', area.lower),
      board(finish.upper, 'Wall and tall fronts', area.upper),
      board(finish.splashback, 'Splashback', area.splashback),
      board('W980', 'Inside the cabinets', area.carcass),
    ].filter((b) => b.area > 0),
    fittings: [
      { name: `Blum ${hinge.name} hinges`, count: hinges, unit: '' },
      { name: `Blum ${DRAWERS.find((x) => x.key === finish.drawers)!.name} drawers`, count: drawers, unit: '' },
      { name: `Blum ${LIFTS.find((l) => l.key === lift)!.name} lifts`, count: lifts, unit: ' sets' },
    ].filter((f) => f.count > 0),
  }
}
