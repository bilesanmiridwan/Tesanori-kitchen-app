import { useLocalSearchParams } from 'expo-router'
import { useMemo, useState } from 'react'
import { useWindowDimensions, View } from 'react-native'
import { bestTurn, planDrawing, spaceDrawing } from '../../core/drawing'
import { checks, worktopLength, type Design } from '../../core/layout'
import { decorLabel, finishName, materials } from '../../core/materials'
import { contactErrors, quoteText, schedule, type Contact } from '../../core/quote'
import { formatLength, formatWidth, MARKETS } from '../../core/units'
import { sendByEmail, sendByWhatsApp, type Sent } from '../../send'
import { useStore } from '../../state/store'
import { DrawingView } from '../../ui/DrawingView'
import { Body, Button, C, Card, Choice, Field, styles, Title } from '../../ui/kit'
import { Missing, Page } from '../../ui/Screen'

export default function QuoteScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const design = useStore().designs.find((d) => d.id === id)
  return design ? <Quote design={design} /> : <Missing />
}

function Quote({ design }: { design: Design }) {
  const { market, room, items } = design
  const wide = useWindowDimensions().width >= 640
  const [contact, setContact] = useState<Contact>({ name: '', email: '', phone: '', location: '', project: room.existing.length ? 'Renovation' : 'New kitchen', message: '' })
  const [tried, setTried] = useState(false)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<{ good: boolean; text: string }>()
  const errors = tried ? contactErrors(contact) : {}
  const [plan, space] = useMemo(() => [planDrawing(design), spaceDrawing(design, bestTurn(design), 32)], [design])
  const needs = useMemo(() => materials(design), [design])
  const mustFix = checks(room, market, items).filter((c) => c.level === 'fix').length
  const field = (key: Exclude<keyof Contact, 'project'>) => ({ value: contact[key], error: errors[key], onChangeText: (value: string) => setContact((c) => ({ ...c, [key]: value })) })

  const send = async (how: 'email' | 'whatsapp') => {
    setTried(true)
    setResult(undefined)
    if (Object.keys(contactErrors(contact)).length) return setResult({ good: false, text: 'Fill in the marked fields first.' })
    setBusy(true)
    try {
      const text = quoteText(design, contact)
      const sent: Sent = how === 'email' ? await sendByEmail(design, contact.name, text) : await sendByWhatsApp(text)
      if (sent === 'sent') setResult({ good: true, text: 'Your request is on its way. We reply by email.' })
      if (sent === 'opened') setResult({ good: true, text: `Your request is ready in ${how === 'email' ? 'your email app' : 'WhatsApp'}. Press send there to finish.` })
    } catch {
      setResult({ good: false, text: `${how === 'email' ? 'Your email app' : 'WhatsApp'} did not open. Try the other option.` })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Page step="Quote">
      <Title>Request a quote</Title>
      <Body tone="soft">We price your design and reply with a quote in {MARKETS[market].currency === 'Naira' ? 'naira' : 'US dollars'}. A site measure comes before anything is made.</Body>
      {room.source === 'sample' ? <View style={{ backgroundColor: C.sand, borderRadius: 12, padding: 14 }}><Body>This is the sample room, not your kitchen. Scan or measure your own room for a real quote.</Body></View> : null}
      <View style={{ flexDirection: wide ? 'row' : 'column', gap: 12 }}>
        <View style={{ flex: wide ? 1 : undefined, height: 240 }}><DrawingView drawing={plan} label="Your floor plan" /></View>
        <View style={{ flex: wide ? 1 : undefined, height: 240 }}><DrawingView drawing={space} label="Your kitchen in 3D" /></View>
      </View>
      <Card>
        <Title size={22} level={2}>What is included</Title>
        {items.length ? schedule(design).map((r) => (
          <View key={r.name + r.width} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
            <View style={{ flex: 1 }}><Body>{r.name}, {formatWidth(r.width, market)}</Body></View>
            <Body>{r.count}</Body>
          </View>
        )) : <Body tone="soft">No cabinets yet. You can still send the room and ask us to design it.</Body>}
        <Body tone="soft" size={14}>Worktop run {formatLength(worktopLength(market, items), market)}. {finishName(design.finish)}.</Body>
        {items.length ? (
          <View style={{ gap: 4 }}>
            <Title size={18} level={3}>Materials estimate</Title>
            {needs.boards.map((b) => <Body key={b.use} size={14}>{b.use}: {b.area.toFixed(1)} m² of Egger {decorLabel(b.code)}</Body>)}
            {needs.fittings.map((f) => <Body key={f.name} size={14}>{f.name}: {f.count}{f.unit}</Body>)}
          </View>
        ) : null}
        {mustFix ? <Body tone="clay" size={14}>{mustFix === 1 ? 'One item does' : `${mustFix} items do`} not fit the room. You can send it as it is and we will adjust the layout.</Body> : null}
      </Card>
      <Choice label="Project" value={contact.project} onChange={(project) => setContact((c) => ({ ...c, project }))} options={[{ value: 'New kitchen', label: 'New kitchen' }, { value: 'Renovation', label: 'Renovation' }]} />
      <Field label="Name" autoComplete="name" textContentType="name" {...field('name')} />
      <Field label="Email" autoComplete="email" textContentType="emailAddress" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} {...field('email')} />
      <Field label="Phone (optional)" autoComplete="tel" textContentType="telephoneNumber" keyboardType="phone-pad" {...field('phone')} />
      <Field label="City or area of the kitchen" {...field('location')} />
      <Field label="Anything we should know? (optional)" multiline {...field('message')} />
      <View style={styles.row}>
        <Button label={busy ? 'Preparing…' : 'Send by email'} disabled={busy} onPress={() => send('email')} />
        <Button kind="line" label="Send by WhatsApp" disabled={busy} onPress={() => send('whatsapp')} />
      </View>
      {result ? <View accessibilityLiveRegion="polite"><Body tone={result.good ? 'ink' : 'clay'}>{result.text}</Body></View> : null}
      <Body tone="soft" size={13}>Your details and design go to TESANORI Studios only when you press send in your email app or WhatsApp.</Body>
    </Page>
  )
}
