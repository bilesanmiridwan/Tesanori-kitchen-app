import { useLocalSearchParams } from 'expo-router'
import { useMemo, useState } from 'react'
import { Text, useWindowDimensions, View } from 'react-native'
import { bestTurn, cropped, planDrawing, spaceDrawing, type Drawing } from '../../core/drawing'
import { checks, worktopLength, type Design } from '../../core/layout'
import { decorLabel, finishName, materials } from '../../core/materials'
import { contactErrors, quoteText, schedule, type Contact } from '../../core/quote'
import { formatLength, formatWidth, MARKETS } from '../../core/units'
import { sendByEmail, sendByWhatsApp, type Sent } from '../../send'
import { useStore } from '../../state/store'
import { Sheet } from '../../ui/Brand'
import { DrawingView } from '../../ui/DrawingView'
import { Body, Button, C, Choice, F, Field, Notice, Section, Title } from '../../ui/kit'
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
  const [result, setResult] = useState<{ text: string }>()
  const errors = tried ? contactErrors(contact) : {}
  const [plan, space] = useMemo(() => [planDrawing(design, { sheet: 'green' }), cropped(spaceDrawing(design, bestTurn(design), 32).shapes)], [design])
  const needs = useMemo(() => materials(design), [design])
  const mustFix = checks(room, market, items).filter((c) => c.level === 'fix').length
  const field = (key: Exclude<keyof Contact, 'project'>) => ({ value: contact[key], error: errors[key], onChangeText: (value: string) => setContact((c) => ({ ...c, [key]: value })) })

  const send = async (how: 'email' | 'whatsapp') => {
    setTried(true)
    setResult(undefined)
    if (Object.keys(contactErrors(contact)).length) return setResult({ text: 'Fill in the marked fields first.' })
    setBusy(true)
    try {
      const text = quoteText(design, contact)
      const sent: Sent = how === 'email' ? await sendByEmail(design, contact.name, text) : await sendByWhatsApp(text)
      if (sent === 'sent') setResult({ text: 'Your request is on its way. We reply by email.' })
      if (sent === 'opened') setResult({ text: `Your request is ready in ${how === 'email' ? 'your email app' : 'WhatsApp'}. Press send there to finish.` })
    } catch {
      setResult({ text: `${how === 'email' ? 'Your email app' : 'WhatsApp'} did not open. Try the other option.` })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Page
      step="Quote"
      hero={
        <View style={{ gap: 26 }}>
          <Title size={wide ? 84 : 58} light center>Request a quote</Title>
          <View style={{ flexDirection: wide ? 'row' : 'column', gap: 16 }}>
            {[[plan, 'Your floor plan'], [space, 'Your kitchen in 3D']].map(([drawing, label]) => (
              <View key={label as string} style={{ flex: wide ? 1 : undefined, height: 270 }}><Sheet inset={0}><View style={{ flex: 1, padding: 14 }}><DrawingView drawing={drawing as Drawing} label={label as string} /></View></Sheet></View>
            ))}
          </View>
        </View>
      }
    >
      <Body>We price your design and reply with a quote in {MARKETS[market].currency === 'Naira' ? 'naira' : 'US dollars'}. A site measure comes before anything is made.</Body>
      {room.source === 'sample' ? <Notice>This is the sample room, not your kitchen. Scan or measure your own room for a real quote.</Notice> : null}
      <View style={{ gap: 14 }}>
        <Title size={40} level={2}>What is included</Title>
        <View>
        {items.length ? schedule(design).map((r) => (
          <Line key={r.name + r.width} name={`${r.name}, ${formatWidth(r.width, market)}`} value={String(r.count)} />
        )) : <Body tone="soft">No cabinets yet. You can still send the room and ask us to design it.</Body>}
        </View>
        <Body tone="soft" size={14}>Worktop run {formatLength(worktopLength(market, items), market)}. {finishName(design.finish)}.</Body>
        {items.length ? (
          <View style={{ gap: 14, paddingTop: 16 }}>
            <Title size={40} level={2}>Materials</Title>
            <Body tone="soft" size={14}>An estimate before cutting waste.</Body>
            <View>
              {needs.boards.map((b) => <Line key={b.use} name={b.use} note={`Egger ${decorLabel(b.code)}`} value={`${b.area.toFixed(1)} m²`} />)}
              {needs.fittings.map((f) => <Line key={f.name} name={f.name} value={`${f.count}${f.unit}`} />)}
            </View>
          </View>
        ) : null}
        {mustFix ? <Body tone="clay" size={14}>{mustFix === 1 ? 'One item does' : `${mustFix} items do`} not fit the room. You can send it as it is and we will adjust the layout.</Body> : null}
      </View>
      <Section><Title size={40} level={2}>Your details</Title></Section>
      <Choice label="Project" value={contact.project} onChange={(project) => setContact((c) => ({ ...c, project }))} options={[{ value: 'New kitchen', label: 'New kitchen' }, { value: 'Renovation', label: 'Renovation' }]} />
      <Field label="Name" autoComplete="name" textContentType="name" {...field('name')} />
      <Field label="Email" autoComplete="email" textContentType="emailAddress" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} {...field('email')} />
      <Field label="Phone (optional)" autoComplete="tel" textContentType="telephoneNumber" keyboardType="phone-pad" {...field('phone')} />
      <Field label="City or area of the kitchen" {...field('location')} />
      <Field label="Anything we should know? (optional)" multiline {...field('message')} />
      <View style={{ flexDirection: wide ? 'row' : 'column', gap: 10 }}>
        <Button label={busy ? 'Preparing…' : 'Send by email'} disabled={busy} onPress={() => send('email')} />
        <Button kind="line" label="Send by WhatsApp" disabled={busy} onPress={() => send('whatsapp')} />
      </View>
      {result ? <Notice>{result.text}</Notice> : null}
      <Body tone="soft" size={13}>Your details and design go to TESANORI Studios only when you press send in your email app or WhatsApp.</Body>
    </Page>
  )
}

function Line({ name, note, value }: { name: string; note?: string; value: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 16, paddingVertical: 11, borderTopWidth: 1, borderColor: C.line }}>
      <View style={{ flex: 1 }}><Body>{name}</Body>{note ? <Body tone="soft" size={13}>{note}</Body> : null}</View>
      <Text style={{ fontFamily: F.serif, fontSize: 24, lineHeight: 26, color: C.ink }}>{value}</Text>
    </View>
  )
}
