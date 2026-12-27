import { Platform, Share } from 'react-native'
import { toCode, type Shared } from './core/share'

const HOME = 'https://tesanori-kitchen.expo.app'

/** The design sits after the #, which browsers never send to the website. */
export const designLink = (design: Shared) => `${Platform.OS === 'web' && window.location.protocol === 'https:' ? window.location.origin : HOME}/open#${toCode(design)}`

/** Opens the phone's share sheet, or copies the link where there is none. */
export async function shareDesign(design: Shared): Promise<'shared' | 'copied' | 'cancelled'> {
  const url = designLink(design)
  const title = `${design.name}, TESANORI Kitchen`
  if (Platform.OS !== 'web') {
    const { action } = await Share.share({ url, title })
    return action === Share.dismissedAction ? 'cancelled' : 'shared'
  }
  // Computers have a share sheet too, but a copied link is quicker there.
  if (navigator.share && window.matchMedia('(pointer: coarse)').matches) {
    try {
      await navigator.share({ url, title })
      return 'shared'
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') return 'cancelled'
    }
  }
  await navigator.clipboard.writeText(url)
  return 'copied'
}
