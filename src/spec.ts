import * as Print from 'expo-print'
import { Platform, Share } from 'react-native'
import { quoteHtml } from './core/drawing'
import type { Design } from './core/layout'
import { specText } from './core/quote'

/** Plan, 3D, wall drawings and materials as a PDF: the share sheet on a phone, the print window in a browser. */
export async function saveSpec(design: Design) {
  const html = quoteHtml(design, design.name, specText(design))
  if (Platform.OS !== 'web') {
    const { uri } = await Print.printToFileAsync({ html })
    await Share.share({ url: uri, title: `${design.name}, TESANORI Kitchen` })
    return
  }
  const tab = window.open('', '_blank')
  if (!tab) throw new Error('blocked')
  tab.document.write(html)
  tab.document.close()
  tab.focus()
  tab.print()
}
