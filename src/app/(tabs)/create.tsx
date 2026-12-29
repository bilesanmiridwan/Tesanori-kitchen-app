import { router } from 'expo-router'
import { useMemo, useState } from 'react'
import { Pressable, Text, useWindowDimensions, View } from 'react-native'
import { planDrawing } from '../../core/drawing'
import { layout, LAYOUTS, type LayoutKey } from '../../core/layouts'
import { presetFinish } from '../../core/materials'
import { SAMPLE_SCAN } from '../../core/sample'
import { roomFromScan, type ScanResult } from '../../core/scan'
import { starters } from '../../core/starters'
import { canScan, scanRoom } from '../../scanner'
import { useStore } from '../../state/store'
import { DrawingView } from '../../ui/DrawingView'
import { C, Choice, F, Group, Notice, Row, Title } from '../../ui/kit'
import { hero } from '../../ui/Looks'
import { TabPage } from '../../ui/Screen'
import { StarterCard } from '../../ui/Starters'

type Filter = 'all' | 'small' | 'island'

/** Every way to begin: your own room, a layout from the library, or a finished kitchen to change. */
export default function Create() {
  const { ready, market, create } = useStore()
  const wide = useWindowDimensions().width >= 760
  const [error, setError] = useState<string>()
  const [filter, setFilter] = useState<Filter>('all')
  const open = (result: ScanResult | null, sample = false) => {
    if (!result) return
    if (!result.ok) return setError(result.reason)
    router.push({ pathname: '/room/[id]', params: { id: create(sample ? { ...result.room, source: 'sample' } : result.room), notes: result.notes.join(' ') } })
  }
  const scan = async () => {
    setError(undefined)
    try {
      open(await scanRoom())
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The scan did not finish. Try again.')
    }
  }
  const shown = starters(market).filter((s) => filter === 'all' || (filter === 'island' ? s.island : s.floor < 13_000_000))
  if (!ready) return null
  return (
    <TabPage title="Create">
      {error ? <Notice>{error}</Notice> : null}
      <Group title="Use your own room">
        {canScan() ? <Row icon="scan" name="Scan the room" note="Walk round with your iPhone. It measures for you." onPress={scan} /> : null}
        <Row icon="ruler" name="Enter measurements" note="Type in the wall lengths." onPress={() => router.push('/measure')} />
        <Row icon="kitchens" name="Try a sample kitchen" note="See what a scanned room looks like." onPress={() => open(roomFromScan(SAMPLE_SCAN), true)} />
      </Group>
      <View style={{ gap: 12 }}>
        <Title size={24} level={2}>Layout library</Title>
        <View style={{ flexDirection: wide ? 'row' : 'column', gap: 14 }}>{LAYOUTS.map((l) => <View key={l.key} style={{ flex: wide ? 1 : undefined }}><LayoutCard id={l.key} name={l.name} /></View>)}</View>
      </View>
      <View style={{ gap: 12 }}>
        <Title size={24} level={2}>Finished kitchens</Title>
        <Choice<Filter> label="Show" value={filter} onChange={setFilter} options={[{ value: 'all', label: 'All' }, { value: 'small', label: 'Small' }, { value: 'island', label: 'With island' }]} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
          {shown.map((s) => <View key={s.key} style={{ width: wide ? '31.5%' : '48%' }}><StarterCard starter={s} /></View>)}
        </View>
      </View>
    </TabPage>
  )
}

/** The same kitchen as a plan and in 3D. */
function LayoutCard({ id, name }: { id: LayoutKey; name: string }) {
  const { market } = useStore()
  const { plan, space, island } = useMemo(() => {
    const l = layout(market, id)!
    const scene = { room: l.room, items: l.items, market, finish: presetFinish('harmattan') }
    return { plan: planDrawing(scene, { sheet: 'green', labels: false }), space: hero(scene), island: layout(market, id, true) !== null }
  }, [market, id])
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${name} layout`} onPress={() => router.push({ pathname: '/layout/[key]', params: { key: id } })} style={({ pressed }) => ({ borderRadius: 24, overflow: 'hidden', backgroundColor: C.green, opacity: pressed ? 0.85 : 1 })}>
      <View style={{ flexDirection: 'row', height: 150 }}>
        <View style={{ flex: 1, padding: 12 }}><DrawingView drawing={plan} label="" /></View>
        <View style={{ flex: 1.3, padding: 10, backgroundColor: C.mist }}><DrawingView drawing={space} label="" /></View>
      </View>
      <View style={{ paddingHorizontal: 16, paddingVertical: 12 }}>
        <Text style={{ fontFamily: F.serif, fontSize: 24, lineHeight: 28, color: C.paper }}>{name}</Text>
        <Text style={{ fontFamily: F.sans, fontSize: 13, lineHeight: 18, color: C.sage }}>{island ? 'With or without an island' : 'No island'}</Text>
      </View>
    </Pressable>
  )
}
