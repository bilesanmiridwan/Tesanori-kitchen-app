import { requireOptionalNativeModule } from 'expo'
import { tapeOut, type Design } from './core/layout'
import { roomFromScan, type RawScan, type ScanResult } from './core/scan'

interface RoomScanModule {
  isSupported(): boolean
  scan(): Promise<string | null>
  canTapeOut(): boolean
  tapeOut(plan: string): Promise<void>
}

/** Null on the web, on Android and in Expo Go: only our own iPhone build contains it. */
const native = requireOptionalNativeModule<RoomScanModule>('RoomScan')

export const canScan = () => native?.isSupported() ?? false

/** Opens the scanner. Null when the person cancels. */
export async function scanRoom(): Promise<ScanResult | null> {
  if (!native) return { ok: false, reason: 'Scanning needs the TESANORI Kitchen iPhone app.' }
  const json = await native.scan()
  return json === null ? null : roomFromScan(JSON.parse(json) as RawScan)
}

export const canTapeOut = () => native?.canTapeOut() ?? false

/** Shows the design at full size through the camera. */
export async function showInRoom(design: Design) {
  const plan = tapeOut(design.room, design.market, design.items)
  if (native && plan) await native.tapeOut(JSON.stringify(plan))
}
