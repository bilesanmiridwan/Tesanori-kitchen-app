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

/** Sizes a person may change, in millimetres. Appliances and worktop heights are fixed, so runs stay level. */
export const ADJUST: Partial<Record<ItemKind, { depth?: [number, number]; height?: [number, number] }>> = {
  base: { depth: [300, 900] }, drawers: { depth: [300, 900] }, sink: { depth: [550, 900] },
  wall: { depth: [200, 600], height: [300, 1200] },
  larder: { depth: [300, 900], height: [1200, 2700] }, fridge: { depth: [500, 900], height: [1200, 2200] },
  island: { depth: [600, 1500] },
}
/** The catalogue entry with one item's own depth and height. */
export function specOf(market: Market, item: { kind: ItemKind; depth?: number; height?: number }): Spec {
  const spec = catalogue(market)[item.kind]
  return item.depth || item.height ? { ...spec, depth: item.depth ?? spec.depth, height: item.height ?? spec.height } : spec
}
