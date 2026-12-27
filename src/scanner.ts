import { requireOptionalNativeModule } from 'expo'
import { roomFromScan, type RawScan, type ScanResult } from './core/scan'

interface RoomScanModule {
  isSupported(): boolean
  scan(): Promise<string | null>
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
