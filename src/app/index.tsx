import { router } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useMemo, useState } from 'react'
import { Alert, Platform, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { spaceDrawing } from '../core/drawing'
import { addItem, suggest, type Design } from '../core/layout'
import { presetFinish } from '../core/materials'
import { SAMPLE_SCAN } from '../core/sample'
import { roomFromScan, type ScanResult } from '../core/scan'
import { addOpening, shapeRoom } from '../core/room'
import { MARKETS, type Market } from '../core/units'
import { canScan, scanRoom } from '../scanner'
import { useStore } from '../state/store'
import { DrawingView } from '../ui/DrawingView'
import { Body, Button, C, Card, Choice, F, styles, Title } from '../ui/kit'

export default function Home() {
  const { market, setMarket, designs, create, remove } = useStore()
  const inset = useSafeAreaInsets()
  const wide = useWindowDimensions().width >= 860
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
    <ScrollView style={{ backgroundColor: C.paper }} contentContainerStyle={{ paddingBottom: inset.bottom + 40 }}>
      <StatusBar style="light" />
      <View style={{ backgroundColor: C.forest, paddingTop: inset.top }}>
        <View style={{ width: '100%', maxWidth: 1240, alignSelf: 'center', flexDirection: wide ? 'row' : 'column', alignItems: 'center', padding: 24, paddingVertical: wide ? 56 : 28, gap: wide ? 40 : 20 }}>
          <View style={{ flex: wide ? 1 : undefined, width: wide ? undefined : '100%', gap: 18 }}>
            <Text style={{ fontFamily: F.medium, fontSize: 14, color: C.sand }}>TESANORI Kitchen</Text>
            <Title size={wide ? 64 : 44} light>Design your kitchen from the room you have</Title>
            <Text style={{ fontFamily: F.hand, fontSize: wide ? 42 : 34, lineHeight: wide ? 50 : 42, color: C.sand }}>Spaces that belong</Text>
            <Body tone="light" size={16}>{scanner ? 'Scan the room, arrange the cabinets, then ask us for a quote.' : 'Measure the room, arrange the cabinets, then ask us for a quote.'}</Body>
            <Choice<Market> light label="Where is the kitchen?" value={market} onChange={setMarket} options={(['NG', 'US'] as const).map((value) => ({ value, label: MARKETS[value].name }))} />
            <View style={{ gap: 10, flexDirection: wide ? 'row' : 'column', flexWrap: 'wrap' }}>
              {scanner ? <Button kind="fill" label={busy ? 'Opening scanner…' : 'Scan my kitchen'} disabled={busy} onPress={scan} /> : null}
              <Button kind={scanner ? 'lineLight' : 'fill'} label="Enter measurements" onPress={() => router.push('/measure')} />
              <Button kind="lineLight" label="Try a sample kitchen" onPress={() => open(roomFromScan(SAMPLE_SCAN), true)} />
            </View>
            {error ? <Text accessibilityLiveRegion="assertive" style={{ fontFamily: F.medium, fontSize: 14, lineHeight: 21, color: C.sand }}>{error}</Text> : null}
            {!scanner ? <Body tone="light" size={13}>Scanning works in the iPhone app on Pro models with a LiDAR scanner.</Body> : null}
          </View>
          <View style={wide ? { flex: 1.15, height: 500 } : { width: '100%', height: 280 }}><Showpiece market={market} /></View>
        </View>
      </View>

      <View style={{ width: '100%', maxWidth: 1240, alignSelf: 'center', padding: 24, paddingTop: 36, gap: 18 }}>
        <Title size={30} level={2}>Your kitchens</Title>
        {designs.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
            {designs.map((d) => <Saved key={d.id} design={d} wide={wide} onRemove={() => confirmRemove(d, () => remove(d.id))} />)}
          </View>
        ) : (
          <Body tone="soft">Kitchens you start are saved here, on this device.</Body>
        )}
      </View>
    </ScrollView>
  )
}

function confirmRemove(design: Design, onYes: () => void) {
  const text = `Delete “${design.name}”? This cannot be undone.`
  if (Platform.OS === 'web') {
    if (globalThis.confirm(text)) onYes()
  } else Alert.alert('Delete kitchen', text, [{ text: 'Keep', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: onYes }])
}

function Showpiece({ market }: { market: Market }) {
  const drawing = useMemo(() => {
    const base = shapeRoom('rectangle', 5200, 4000)
    const room = addOpening(base, 0, 'window', { width: 1800, height: 1100, sill: 1100 }) ?? base
    const items = suggest(room, market)
    const island = addItem(room, market, items, 'island')
    return spaceDrawing({ room, items: island ? [...items, island] : items, market, finish: presetFinish('warm-minimal') }, 32, 34)
  }, [market])
  return <DrawingView drawing={drawing} label="Example kitchen with an island, drawn in 3D" />
}

function Saved({ design, wide, onRemove }: { design: Design; wide: boolean; onRemove: () => void }) {
  const drawing = useMemo(() => spaceDrawing(design, 35, 32), [design])
  const path = design.items.length ? '/design/[id]' : '/room/[id]'
  return (
    <Card style={{ width: wide ? 300 : '100%' }}>
      <Pressable accessibilityRole="link" accessibilityLabel={`Open ${design.name}`} onPress={() => router.push({ pathname: path, params: { id: design.id } })} style={{ gap: 10 }}>
        <View style={{ height: 160 }}><DrawingView drawing={drawing} label="" /></View>
        <Title size={22} level={3}>{design.name}</Title>
        <Body tone="soft" size={14}>{MARKETS[design.market].name}, {design.items.length} {design.items.length === 1 ? 'item' : 'items'}</Body>
      </Pressable>
      <View style={styles.row}><Button small kind="line" label="Delete" hint={`Deletes ${design.name}`} onPress={onRemove} /></View>
    </Card>
  )
}
