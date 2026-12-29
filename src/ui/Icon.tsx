import Svg, { Path } from 'react-native-svg'
import { C } from './kit'

/** One hand-drawn line set, 24 by 24. */
const PATHS = {
  heart: 'M12 20S4 15 4 9a4 4 0 018-1.500A4 4 0 0120 9c0 6-8 11-8 11z',
  back: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', down: 'M5 9l7 7 7-7', close: 'M6 6l12 12M18 6L6 18', plus: 'M12 5v14M5 12h14', check: 'M5 12.5l4.5 4.5L19 7.5',
  undo: 'M8 5L4 9l4 4M4 9h10a5.5 5.5 0 010 11H9', redo: 'M16 5l4 4-4 4M20 9H10a5.5 5.5 0 000 11h5', turn: 'M20 12a8 8 0 11-2.6-5.9M20 3.5V7.5h-4',
  more: 'M5 12h.01M12 12h.01M19 12h.01', copy: 'M9 9h11v11H9zM15 9V4H4v11h5', trash: 'M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13', edit: 'M4 20l1-4L16 5l3 3L8 19z',
  kitchens: 'M3 11l9-7 9 7M5 9.5V20h14V9.5M9.5 20v-6h5v6', materials: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z', studio: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM12 12l8-4.5M12 12v9M12 12L4 7.5',
  cabinets: 'M4 4h16v16H4zM12 4v16M9.5 11v2.5M14.5 11v2.5', colours: 'M12 3a9 9 0 100 18c1.6 0 2-1 1.6-2.2-.5-1.5.4-2.8 2-2.8H18a3 3 0 003-3c0-5.500-4-10-9-10zM7.500 11h.01M11 7.500h.01M15.500 8.500h.01', fittings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5a2 2 0 100 4 2 2 0 000-4zM9 15a2 2 0 100 4 2 2 0 000-4z',
  fit: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5', swap: 'M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4', window: 'M4 4h16v16H4zM12 4v16M4 12h16', opening: 'M6 21V3h12v18M3 21h3M18 21h3',
  walls: 'M4 4h16v16H4zM8 8h8v8H8z', door: 'M6 21V3h11v18M3 21h18M13.500 12v1', scan: 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M4 12h16', ruler: 'M3 8h18v8H3zM7 8v3M11 8v4M15 8v3M19 8v4', camera: 'M3 7h4l2-3h6l2 3h4v13H3zM12 10a3.500 3.500 0 100 7 3.500 3.500 0 000-7z',
  share: 'M12 15V4M8 7.500L12 3.500l4 4M7 11H5v9h14v-9h-2',
  mail: 'M3 6h18v12H3zM3 7l9 6 9-6', chat: 'M4 20l1.500-4A8 8 0 1112 20a8 8 0 01-3.700-.9z', link: 'M7 17L17 7M9 7h8v8', wand: 'M4 20L15 9M14 4v3M12.500 5.500h3M19 10v3M17.500 11.500h3M19 4v2M18 5h2',
} as const
export type IconName = keyof typeof PATHS

export function Icon({ name, size = 24, color = C.ink, fill = 'none' }: { name: IconName; size?: number; color?: string; fill?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <Path d={PATHS[name]} fill={fill} stroke={color} strokeWidth={name === 'more' ? 2.6 : 1.5} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  )
}
