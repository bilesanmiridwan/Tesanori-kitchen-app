import type { RawScan, ScanObject, ScanSurface } from './scan'

/**
 * A made-up scan in the exact form the iPhone module returns, for trying the app without a LiDAR phone.
 * The room is 4.2 x 3.4 m, turned 17 degrees, with walls out of order and ends that do not quite meet.
 */
const TURN = (17 * Math.PI) / 180
const at = (x: number, z: number) => ({ x: x * Math.cos(TURN) - z * Math.sin(TURN) + 1.3, z: x * Math.sin(TURN) + z * Math.cos(TURN) - 0.7 })
const dir = (degrees: number) => ({ dx: Math.cos(TURN + (degrees * Math.PI) / 180), dz: Math.sin(TURN + (degrees * Math.PI) / 180) })
const surface = (id: string, x: number, z: number, degrees: number, width: number, height: number, y: number, parentId?: string): ScanSurface => ({ id, ...at(x, z), y, ...dir(degrees), width, height, parentId })
const object = (category: string, x: number, z: number, degrees: number, width: number, depth: number, height: number): ScanObject => ({ id: category + x, category, ...at(x, z), y: height / 2 - 1.4, ...dir(degrees), width, depth, height })

export const SAMPLE_SCAN: RawScan = {
  walls: [
    surface('south', 2.1, 3.4, 181, 4.14, 2.7, -0.05),
    surface('north', 2.1, 0, 0, 4.2, 2.7, -0.05),
    surface('west', 0, 1.7, 91, 3.32, 2.7, -0.05),
    surface('east', 4.2, 1.7, 89.5, 3.4, 2.69, -0.05),
  ],
  doors: [surface('door', 3.3, 3.4, 180, 0.9, 2.1, -0.35, 'south')],
  windows: [surface('window', 2.1, 0, 0, 1.4, 1.1, 0.2, 'north')],
  openings: [],
  objects: [
    object('storage', 1.0, 0.3, 0, 2.0, 0.6, 0.9),
    object('sink', 2.1, 0.3, 0, 0.6, 0.5, 0.2),
    object('stove', 0.3, 1.6, 90, 0.6, 0.6, 0.9),
    object('refrigerator', 3.85, 0.35, 0, 0.7, 0.7, 1.8),
    object('chair', 2.5, 2.4, 0, 0.5, 0.5, 0.9),
  ],
}
