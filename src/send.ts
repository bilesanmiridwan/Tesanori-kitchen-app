import * as Linking from 'expo-linking'
import * as MailComposer from 'expo-mail-composer'
import * as Print from 'expo-print'
import { Platform } from 'react-native'
import { quoteHtml } from './core/drawing'
import type { Design } from './core/layout'

/** The studio's published contacts, the same ones tesanori.com uses. */
export const EMAIL = 'hello@tesanori.com'
export const WHATSAPP = '447458952200'

export type Sent = 'sent' | 'opened' | 'cancelled'

/** On a phone with Mail set up this attaches a PDF of the plan; anywhere else it opens the person's email app. */
export async function sendByEmail(design: Design, name: string, text: string): Promise<Sent> {
  const subject = `TESANORI Kitchen quote request: ${name.trim()}`
  if (Platform.OS !== 'web' && (await MailComposer.isAvailableAsync())) {
    const { uri } = await Print.printToFileAsync({ html: quoteHtml(design, 'TESANORI Kitchen', text) })
    const { status } = await MailComposer.composeAsync({ recipients: [EMAIL], subject, body: text, attachments: [uri] })
    return status === MailComposer.MailComposerStatus.SENT ? 'sent' : status === MailComposer.MailComposerStatus.CANCELLED ? 'cancelled' : 'opened'
  }
  await Linking.openURL(`mailto:${EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`)
  return 'opened'
}

export async function sendByWhatsApp(text: string): Promise<Sent> {
  const url = `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(text)}`
  // In a browser Linking would replace the app, so WhatsApp gets its own tab.
  if (Platform.OS === 'web') {
    const tab = window.open(url, '_blank')
    if (!tab) throw new Error('blocked')
    tab.opener = null
  } else await Linking.openURL(url)
  return 'opened'
}
