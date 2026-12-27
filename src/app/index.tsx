import * as Linking from 'expo-linking'
import { router } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useMemo, useRef, useState } from 'react'
import { Alert, Image, Platform, Pressable, ScrollView, Text, useWindowDimensions, View, type ScrollViewInstance } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { bestTurn, cropped, spaceDrawing } from '../core/drawing'
import { addItem, suggest, type Design } from '../core/layout'
import { presetFinish } from '../core/materials'
import { SAMPLE_SCAN } from '../core/sample'
import { roomFromScan, type ScanResult } from '../core/scan'
import { addOpening, shapeRoom } from '../core/room'
import { MARKETS, type Market } from '../core/units'
import { canScan, scanRoom } from '../scanner'
import { EMAIL } from '../send'
import { useStore } from '../state/store'
import { Emblem, LineToLight, Mark, Masthead, Seal, Sheet } from '../ui/Brand'
import { DrawingView } from '../ui/DrawingView'
import { Body, Button, C, Caps, Choice, F, Notice, Title } from '../ui/kit'

export default function Home() {
  const { market, setMarket, designs, create, remove } = useStore()
  const inset = useSafeAreaInsets()
  const { width, height } = useWindowDimensions()
  const wide = width >= 860
  const scroll = useRef<ScrollViewInstance>(null)
  const saved = useRef(0)
  const [lit, setLit] = useState(true)
  const showpiece = useMemo(() => example(market), [market])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const scanner = canScan()

  const open = (result: ScanResult | null, sample = false) => {
    if (!result) return
    if (!result.ok) return setError(result.reason)
    router.push({ pathname: '/room/[id]', params: { id: create(sample ? { ...result.room, source: 'sample' } : result.room), notes: result.notes.join(' ') } })
  }
  const scan = async () => {
    setBusy(true)
    setError(undefined)
    try {
      open(await scanRoom())
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The scan did not finish. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <ScrollView ref={scroll} style={{ backgroundColor: C.mist }}>
      <StatusBar style="dark" />
      <View style={{ minHeight: height, paddingTop: inset.top, backgroundColor: C.mist }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', padding: 16, paddingBottom: 0 }}>
          <Seal size={wide ? 92 : 66} />
          {designs.length ? (
            <Pressable accessibilityRole="link" accessibilityLabel="Your kitchens" onPress={() => scroll.current?.scrollTo({ y: saved.current, animated: true })} style={{ minHeight: 44, alignItems: 'flex-end', paddingTop: 8, paddingRight: 4 }}>
              <Text style={{ fontFamily: F.serif, fontSize: 18, lineHeight: 18, textTransform: 'uppercase', color: C.ink }}>Your</Text>
              <Text style={{ fontFamily: F.serif, fontSize: 18, lineHeight: 18, textTransform: 'uppercase', color: C.ink, borderBottomWidth: 1, borderColor: C.ink }}>kitchens</Text>
            </Pressable>
          ) : null}
        </View>
        <View style={{ marginTop: wide ? -84 : 0, zIndex: 1 }}><Masthead rows={['Tesanori', 'Kitchen']} hand="Spaces that belong" size={wide ? Math.min(width * 0.1, height * 0.155) : Math.min(width * 0.21, 110)} /></View>
        <View style={{ flex: 1, minHeight: 230, marginTop: wide ? -28 : 0, paddingHorizontal: wide ? 60 : 12 }}>
          <LineToLight drawing={showpiece} lit={lit} field={C.mist} ink={C.ink} label="Example kitchen with an island, drawn in 3D" />
        </View>
        <View style={{ alignItems: 'center' }}><Choice label="Show the example as" value={lit ? 'render' : 'drawing'} onChange={(v) => setLit(v === 'render')} options={[{ value: 'render', label: 'Render' }, { value: 'drawing', label: 'Drawing' }]} /></View>
        <View style={{ width: '100%', maxWidth: 620, alignSelf: 'center', padding: 20, paddingTop: 8, paddingBottom: 28, gap: 12 }}>
          <Body center size={16}>{scanner ? 'Scan the room, arrange the cabinets, then ask us for a quote.' : 'Measure the room, arrange the cabinets, then ask us for a quote.'}</Body>
          <View style={{ gap: 10, flexDirection: wide ? 'row' : 'column' }}>
            {scanner ? <Button style={wide && { flex: 1 }} label={busy ? 'Opening scanner…' : 'Scan my kitchen'} disabled={busy} onPress={scan} /> : null}
            <Button style={wide && { flex: 1 }} kind={scanner ? 'line' : 'main'} label="Enter measurements" onPress={() => router.push('/measure')} />
            <Button style={wide && { flex: 1 }} kind="line" label="Try a sample kitchen" onPress={() => open(roomFromScan(SAMPLE_SCAN), true)} />
          </View>
          {error ? <Notice>{error}</Notice> : null}
        </View>
      </View>

      <View style={{ backgroundColor: C.green, flexDirection: wide ? 'row' : 'column' }}>
        <Image source={require('../../assets/kitchen.webp')} accessibilityLabel="Kitchen with an island and pendant lights, by TESANORI Studios" alt="Kitchen with an island and pendant lights, by TESANORI Studios" resizeMode="cover" style={wide ? { width: '50%', height: 620 } : { width: '100%', height: width * 0.82 }} />
        <View style={{ flex: wide ? 1 : undefined, justifyContent: 'center', padding: wide ? 64 : 24, paddingVertical: 52, gap: 30 }}>
          {STEPS.map(([name, text]) => (
            <View key={name} style={{ gap: 8 }}>
              <Title size={wide ? 68 : 54} light level={2}>{name}</Title>
              <Body tone="light">{text}</Body>
            </View>
          ))}
          <View style={{ borderTopWidth: 1, borderColor: C.lineLight, paddingTop: 16, gap: 2 }}>
            <Body tone="light" size={14}>Where is the kitchen?</Body>
            <Choice<Market> light label="Where is the kitchen?" value={market} onChange={setMarket} options={(['NG', 'US'] as const).map((value) => ({ value, label: MARKETS[value].name }))} />
          </View>
          {!scanner ? <Body tone="light" size={14}>Scanning works in the iPhone app on Pro models with a LiDAR scanner.</Body> : null}
        </View>
      </View>

      <View onLayout={(e) => { saved.current = e.nativeEvent.layout.y }} style={{ backgroundColor: C.paper, paddingHorizontal: 20, paddingVertical: 64 }}>
        <View style={{ width: '100%', maxWidth: 1240, alignSelf: 'center', gap: 36 }}>
          <View style={{ alignItems: 'center', gap: 16 }}>
            <Emblem />
            <Title size={wide ? 84 : 54} level={2} center>Your kitchens</Title>
            {designs.length ? null : <Body tone="soft" center>Kitchens you start are saved here, on this device.</Body>}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 24, justifyContent: 'center' }}>
            {designs.map((d) => <Saved key={d.id} design={d} wide={wide} onRemove={() => confirmRemove(d, () => remove(d.id))} />)}
          </View>
        </View>
      </View>

      <View style={{ backgroundColor: C.forest, alignItems: 'center', paddingHorizontal: 20, paddingTop: 72, paddingBottom: inset.bottom + 48, gap: 22 }}>
        <Pressable accessibilityRole="link" accessibilityLabel={`Email ${EMAIL}`} onPress={() => Linking.openURL(`mailto:${EMAIL}`)}>
          <Title size={wide ? 96 : Math.min(width * 0.135, 64)} level={2} light center>{EMAIL.replace('@', '@\n')}</Title>
        </Pressable>
        <Mark width={64} />
        <Caps color={C.paper}>Spaces that belong</Caps>
        <Button small kind="lineLight" label="tesanori.com" hint="Opens the studio’s website" onPress={() => Linking.openURL('https://www.tesanori.com')} />
      </View>
    </ScrollView>
  )
}

const STEPS = [
  ['Room', 'Scan it with an iPhone or type in the wall lengths. You get a plan with every dimension.'],
  ['Design', 'Arrange the cabinets, then choose Egger boards and Blum fittings.'],
  ['Quote', 'Send us the design. We price it and reply.'],
] as const

function confirmRemove(design: Design, onYes: () => void) {
  const text = `Delete “${design.name}”? This cannot be undone.`
  if (Platform.OS === 'web') {
    if (globalThis.confirm(text)) onYes()
  } else Alert.alert('Delete kitchen', text, [{ text: 'Keep', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: onYes }])
}

/** The studio's own example, for the opening picture. */
function example(market: Market) {
  const base = shapeRoom('rectangle', 5200, 3600)
  const room = addOpening(base, 0, 'window', { width: 1800, height: 1100, sill: 1100 }) ?? base
  const items = suggest(room, market)
  const island = addItem(room, market, items, 'island')
  const scene = { room, items: island ? [...items, island] : items, market, finish: presetFinish('forest-oak') }
  return cropped(spaceDrawing(scene, bestTurn(scene), 30).shapes)
}

function Saved({ design, wide, onRemove }: { design: Design; wide: boolean; onRemove: () => void }) {
  const drawing = useMemo(() => cropped(spaceDrawing(design, bestTurn(design), 32).shapes), [design])
  const path = design.items.length ? '/design/[id]' : '/room/[id]'
  return (
    <View style={{ width: wide ? 380 : '100%', gap: 14 }}>
      <Pressable accessibilityRole="link" accessibilityLabel={`Open ${design.name}`} onPress={() => router.push({ pathname: path, params: { id: design.id } })} style={{ gap: 14 }}>
        <View style={{ height: 270, backgroundColor: C.green }}><Sheet><View style={{ flex: 1, padding: 34 }}><DrawingView drawing={drawing} label="" /></View></Sheet></View>
        <Title size={34} level={3} center>{design.name}</Title>
      </Pressable>
      <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 20 }}>
        <Caps color={C.soft}>{MARKETS[design.market].name} · {design.items.length} {design.items.length === 1 ? 'item' : 'items'}</Caps>
        <Button small kind="line" label="Delete" hint={`Deletes ${design.name}`} onPress={onRemove} />
      </View>
    </View>
  )
}
