import { router, useLocalSearchParams } from 'expo-router'
import { useMemo, useState } from 'react'
import { View } from 'react-native'
import { bestTurn, cropped, planDrawing, spaceDrawing } from '../../core/drawing'
import { checks, worktopLength, type Design } from '../../core/layout'
import { finishName, labelOf, materialOf, materials } from '../../core/materials'
import { decisions } from '../../core/progress'
import { contactErrors, quoteText, schedule, type Contact } from '../../core/quote'
import { formatLength, formatWidth, MARKETS } from '../../core/units'
import { designLink } from '../../share'
import { sendByEmail, sendByWhatsApp, type Sent } from '../../send'
import { useStore } from '../../state/store'
import { DrawingView } from '../../ui/DrawingView'
import { Body, Button, C, Choice, Field, Group, Notice, Row } from '../../ui/kit'
import { Missing, Page } from '../../ui/Screen'

export default function QuoteScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const design = useStore().designs.find((d) => d.id === id)
  return design ? <Quote design={design} /> : <Missing />
}

function Quote({ design }: { design: Design }) {
  const { market, room, items } = design
  const { update } = useStore()
  const choices = decisions(design)
  const open = choices.filter((d) => !d.sure).length
  const [view, setView] = useState<'plan' | 'space'>('space')
  const [shown, setShown] = useState<'items' | 'materials' | null>(null)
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
      const sent: Sent = how === 'email' ? await sendByEmail(design, contact.name, text) : await sendByWhatsApp(`${text}\n\nOpen this design: ${designLink(design)}`)
      if (sent !== 'cancelled') update(design.id, { asked: new Date().toISOString() })
      if (sent === 'sent') setResult({ text: 'Your request is on its way. We reply by email.' })
      if (sent === 'opened') setResult({ text: `Your request is ready in ${how === 'email' ? 'your email app' : 'WhatsApp'}. Press send there to finish.` })
    } catch {
      setResult({ text: `${how === 'email' ? 'Your email app' : 'WhatsApp'} did not open. Try the other option.` })
    } finally {
      setBusy(false)
    }
  }

  const list = schedule(design)
  return (
    <Page
      title="Request a quote"
      footer={
        <>
          {result ? <Notice>{result.text}</Notice> : null}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button style={{ flex: 1 }} icon="mail" label={busy ? 'Preparing…' : 'Email'} hint="Opens your email app with the request" disabled={busy} onPress={() => send('email')} />
            <Button style={{ flex: 1 }} kind="line" icon="chat" label="WhatsApp" hint="Opens WhatsApp with the request" disabled={busy} onPress={() => send('whatsapp')} />
          </View>
        </>
      }
    >
      <View style={{ backgroundColor: C.green, borderRadius: 24, padding: 14, gap: 12 }}>
        <View style={{ height: 250 }}><DrawingView drawing={view === 'plan' ? plan : space} label={view === 'plan' ? 'Your floor plan' : 'Your kitchen in 3D'} /></View>
        <Choice light label="Picture" value={view} onChange={setView} options={[{ value: 'space', label: '3D' }, { value: 'plan', label: 'Plan' }]} />
      </View>
      {room.source === 'sample' ? <Notice>{room.existing.length ? 'This is the sample room, not your kitchen. Scan or measure your own room for a real quote.' : 'This room still has the sizes it started with. Enter your own wall lengths for a real quote.'}</Notice> : null}
      {mustFix ? <Notice>{mustFix === 1 ? 'One item does' : `${mustFix} items do`} not fit the room. You can send it as it is and we will adjust the layout.</Notice> : null}
      <Group title="Your design">
        {items.length ? <Row name="Cabinets and appliances" value={String(items.length)} end={shown === 'items' ? 'down' : 'next'} onPress={() => setShown(shown === 'items' ? null : 'items')} /> : <Row name="No cabinets yet" note="You can still send the room and ask us to design it." />}
        {shown === 'items' ? list.map((r) => <Row key={r.name + r.width + (r.size ?? '')} name={r.name} note={[formatWidth(r.width, market), r.size].filter(Boolean).join(', ')} value={String(r.count)} />) : null}
        {items.length ? <Row name="Materials" value={finishName(design.finish)} end={shown === 'materials' ? 'down' : 'next'} onPress={() => setShown(shown === 'materials' ? null : 'materials')} /> : null}
        {shown === 'materials' ? needs.boards.map((b) => <Row key={`${b.use}${b.value}`} name={b.use} note={labelOf(materialOf(design.finish, b.id))} value={`${b.area.toFixed(1)} m²`} />) : null}
        {shown === 'materials' ? needs.fittings.map((f) => <Row key={f.name} name={f.name} value={`${f.count}${f.unit}`} />) : null}
        {items.length ? <Row name={open ? `${open} of ${choices.length} choices not confirmed yet` : 'All choices confirmed'} note={open ? 'You can still ask for a quote.' : undefined} onPress={() => router.push({ pathname: '/board/[id]', params: { id: design.id } })} /> : null}
        <Row name="Worktop" value={formatLength(worktopLength(market, items), market)} />
      </Group>
      <View style={{ gap: 16 }}>
        <Choice label="Project" value={contact.project} onChange={(project) => setContact((c) => ({ ...c, project }))} options={[{ value: 'New kitchen', label: 'New kitchen' }, { value: 'Renovation', label: 'Renovation' }]} />
        <Field label="Name" autoComplete="name" textContentType="name" {...field('name')} />
        <Field label="Email" autoComplete="email" textContentType="emailAddress" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} {...field('email')} />
        <Field label="Phone (optional)" autoComplete="tel" textContentType="telephoneNumber" keyboardType="phone-pad" {...field('phone')} />
        <Field label="City or area of the kitchen" {...field('location')} />
        <Field label="Anything we should know? (optional)" multiline {...field('message')} />
      </View>
      <Body tone="soft" size={13}>We reply with a price in {MARKETS[market].currency === 'Naira' ? 'naira' : 'US dollars'}. Material amounts are estimates before cutting waste, and a site measure comes before anything is made. Your details go to TESANORI Studios only when you press send in your email app or WhatsApp.</Body>
    </Page>
  )
}
