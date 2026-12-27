import type { Market } from './units'

export type ItemKind =
  | 'base' | 'drawers' | 'sink' | 'hob' | 'dishwasher' | 'wall' | 'hood' | 'larder' | 'fridge' | 'island'
export type Group = 'Base' | 'Wall' | 'Tall' | 'Island'

export interface Spec {
  name: string
  short: string
  group: Group
  widths: number[]
  depth: number
  /** Height of the underside above the floor. */
  z: number
  height: number
  worktop: boolean
}

const inches = (...values: number[]) => values.map((v) => Math.round(v * 25.4))

function buildCatalogue(market: Market): Record<ItemKind, Spec> {
  const us = market === 'US'
  const depth = us ? 610 : 600
  const counter = us ? 914 : 900
  const upperZ = us ? 1372 : 1450
  const base = { group: 'Base' as const, depth, z: 0, height: counter, worktop: true }
  const upper = { group: 'Wall' as const, depth: us ? 305 : 350, z: upperZ, height: us ? 762 : 720, worktop: false }
  const tall = { group: 'Tall' as const, depth, z: 0, height: us ? 2134 : 2100, worktop: false }
  return {
    base: { name: 'Base cabinet', short: 'Base', ...base, widths: us ? inches(24, 12, 15, 18, 21, 27, 30, 33, 36) : [600, 300, 400, 450, 500, 800, 900, 1000] },
    drawers: { name: 'Drawer cabinet', short: 'Drawers', ...base, widths: us ? inches(24, 12, 15, 18, 21, 30, 36) : [600, 400, 450, 500, 800, 900] },
    sink: { name: 'Sink cabinet', short: 'Sink', ...base, widths: us ? inches(36, 30, 33) : [800, 600, 900, 1000] },
    hob: { name: us ? 'Range' : 'Hob + oven', short: us ? 'Range' : 'Hob', ...base, widths: us ? inches(30, 36) : [600, 900] },
    dishwasher: { name: 'Dishwasher', short: 'DW', ...base, widths: us ? inches(24, 18) : [600, 450] },
    wall: { name: 'Wall cabinet', short: 'Wall', ...upper, widths: us ? inches(24, 12, 15, 18, 21, 27, 30, 33, 36) : [600, 300, 400, 450, 500, 800, 900] },
    hood: { name: 'Hood', short: 'Hood', ...upper, z: upperZ + 100, height: upper.height - 100, widths: us ? inches(30, 36) : [600, 900] },
    larder: { name: 'Tall cabinet', short: 'Tall', ...tall, widths: us ? inches(24, 18, 30, 36) : [600, 400, 500] },
    fridge: { name: 'Fridge', short: 'Fridge', ...tall, height: us ? 1778 : 1850, depth: us ? 762 : 650, widths: us ? inches(36, 30, 33) : [600, 700, 900] },
    island: { name: 'Island', short: 'Island', group: 'Island', depth: us ? 914 : 900, z: 0, height: counter, worktop: true, widths: us ? inches(60, 48, 72, 84, 96) : [1500, 1200, 1800, 2100, 2400] },
  }
}

const CATALOGUES = { NG: buildCatalogue('NG'), US: buildCatalogue('US') }

/** Planning sizes in common use in each market. Final sizes come from the chosen maker. */
export const catalogue = (market: Market) => CATALOGUES[market]

export interface Palette {
  key: string
  name: string
  mood: string
  cabinet: { name: string; color: string }
  upper: { name: string; color: string }
  worktop: { name: string; color: string }
  splashback: { name: string; color: string }
  hardware: { name: string; color: string }
}
const m = (name: string, color: string) => ({ name, color })

/** The TESANORI Kitchen style guide palettes, as published on the /kitchen/ page. */
export const PALETTES: Palette[] = [
  { key: 'forest-oak', name: 'Forest + Oak', mood: 'Deep green, pale oak and honed stone.', cabinet: m('Forest lacquer', '#2b3e2c'), upper: m('White oak', '#c8a57a'), worktop: m('Honed limestone', '#e2dccd'), splashback: m('Handmade zellige', '#c9cfc4'), hardware: m('Aged brass', '#a88a4f') },
  { key: 'warm-minimal', name: 'Warm Minimal', mood: 'Flat paper tones, nothing on show.', cabinet: m('Paper matt', '#eae5d9'), upper: m('Ash veneer', '#d8c3a5'), worktop: m('Sand microcement', '#e6b896'), splashback: m('Sand microcement', '#e6b896'), hardware: m('Recessed pull', '#8d877c') },
  { key: 'lagos-terrazzo', name: 'Lagos Terrazzo', mood: 'Terrazzo, clay tile and dark timber.', cabinet: m('Iroko', '#6b4a32'), upper: m('Lime plaster', '#efe9dc'), worktop: m('Terrazzo', '#ddd5c8'), splashback: m('Clay tile', '#c66b45'), hardware: m('Black steel', '#262622') },
  { key: 'clay-limewash', name: 'Clay + Limewash', mood: 'Soft plaster and handmade surfaces.', cabinet: m('Mushroom matt', '#b5aa98'), upper: m('Limewash', '#e9e2d4'), worktop: m('Travertine', '#d9c7a8'), splashback: m('Terracotta', '#b7674a'), hardware: m('Bronze', '#7a5f43') },
  { key: 'coastal-linen', name: 'Coastal Linen', mood: 'Linen whites, mist and light timber.', cabinet: m('Mist', '#b9c4b4'), upper: m('Linen', '#ece7dc'), worktop: m('Quartz', '#f4f2ec'), splashback: m('Linen', '#ece7dc'), hardware: m('Brushed nickel', '#a7a9a4') },
  { key: 'ink-brass', name: 'Ink + Brass', mood: 'Near-black joinery and warm metal.', cabinet: m('Ink oak', '#2a322c'), upper: m('Smoked walnut', '#4a3527'), worktop: m('Veined marble', '#e4e0d8'), splashback: m('Veined marble', '#e4e0d8'), hardware: m('Satin brass', '#b8964f') },
]
