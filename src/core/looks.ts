import type { LayoutKey } from './layouts'
import { LOOK_PALETTES } from './materials'

/** A whole kitchen in one of the studio's own palettes. The layout is only what it is shown in: any look goes on any layout. */
export interface Look {
  key: string
  name: string
  style: string
  mood: string
  shown: LayoutKey
  about: string
}
const ABOUT: Record<string, Omit<Look, 'key' | 'name' | 'mood'>> = {
  harmattan: { style: 'Warm modern', shown: 'l', about: 'Oak at hand height, sand above it, and a limestone top that runs up the wall. The colours of dry-season light.' },
  'olive-grove': { style: 'Rich natural', shown: 'u', about: 'Walnut on the island and upper cabinets, soft olive below, with small brass knobs and a quiet marble.' },
  'first-light': { style: 'Soft minimal', shown: 'straight', about: 'Pale oak and warm white with thin steel bars. Made for rooms that need more daylight.' },
}
export const LOOKS: Look[] = LOOK_PALETTES.map(({ key, name, mood }) => ({ key, name, mood, ...ABOUT[key]! }))
