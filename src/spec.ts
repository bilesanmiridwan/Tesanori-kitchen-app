import * as Print from 'expo-print'
import { Platform, Share } from 'react-native'
import { packageHtml } from './core/pack'
import type { Design } from './core/layout'
import { specText } from './core/quote'

/** The kitchen, its drawings, moodboard and finish schedule as a PDF: the share sheet on a phone, the print window in a browser. */
export async function saveSpec(design: Design) {
  const html = packageHtml(design, specText(design))
  if (Platform.OS !== 'web') {
    const { uri } = await Print.printToFileAsync({ html })
    await Share.share({ url: uri, title: `${design.name}, TESANORI Kitchen` })
    return
  }
  const tab = window.open('', '_blank')
  if (!tab) throw new Error('blocked')
  tab.document.write(html)
  tab.document.close()
  // Pictures on the moodboard need a moment before they can print.
  if (tab.document.readyState !== 'complete') await new Promise<void>((done) => { tab.addEventListener('load', () => done(), { once: true }); setTimeout(done, 4000) })
  tab.focus()
  tab.print()
}
