import { router, useLocalSearchParams } from 'expo-router'
import { useMemo, useState } from 'react'
import { Text, View } from 'react-native'
import { planDrawing, wallDrawing, wallsToShow } from '../../core/drawing'
import { layout, layoutNotes, LAYOUTS } from '../../core/layouts'
import { finishName, presetFinish } from '../../core/materials'
import { areas, wallName } from '../../core/room'
import { formatArea, formatLength } from '../../core/units'
import { useStore } from '../../state/store'
import { DrawingView } from '../../ui/DrawingView'
import { Palettes } from '../../ui/Finishes'
import { Body, Button, C, Choice, Group, Row, styles } from '../../ui/kit'
import { hero } from '../../ui/Looks'
import { Page } from '../../ui/Screen'

/** One layout in every view. All of them, and the project it starts, come from the same room and cabinets. */
export default function LayoutScreen() {
  const { key } = useLocalSearchParams<{ key: string }>()
  const { ready, market, create } = useStore()
  const plan = LAYOUTS.find((l) => l.key === key)
  const [island, setIsland] = useState(false)
  const [style, setStyle] = useState('harmattan')
  const can = plan ? layout(market, plan.key, true) !== null : false
  const made = plan ? layout(market, plan.key, island && can) : null
  const views = useMemo(() => {
    if (!made) return null
    const scene = { room: made.room, items: made.items, market, finish: presetFinish(style) }
    return { scene, plan: planDrawing(scene, { sheet: 'green' }), space: hero(scene), walls: wallsToShow(scene).map((w) => ({ w, name: wallName(w, scene.room), drawing: wallDrawing(scene, w, { sheet: 'green' }) })) }
  }, [made, market, style])
  if (!ready) return null
  if (!plan || !made || !views) return <Page title="Layout not found" footer={<Button label="See all layouts" onPress={() => router.replace('/create')} />}><Body tone="soft">This layout is not in the library.</Body></Page>
  const { corners } = made.room
  const [width, depth] = [Math.max(...corners.map((c) => c.x)), Math.max(...corners.map((c) => c.y))]
  const notes = layoutNotes(market, made)
  const picture = (drawing: typeof views.plan, label: string, height: number) => <View style={{ height, borderRadius: 24, padding: 12, backgroundColor: C.green }}><DrawingView drawing={drawing} label={label} /></View>
  return (
    <Page title={plan.name} footer={<Button label="Start with this layout" hint="Makes a new kitchen you can change" onPress={() => router.push({ pathname: '/design/[id]', params: { id: create(made.room, { items: made.items, finish: views.scene.finish, name: `${plan.name} kitchen` }) } })} />}>
      <Body tone="soft">{plan.note}</Body>
      {can ? <Choice label="Island" value={island ? 'yes' : 'no'} onChange={(v) => setIsland(v === 'yes')} options={[{ value: 'no', label: 'No island' }, { value: 'yes', label: 'With island' }]} /> : null}
      <View style={{ height: 300, borderRadius: 24, padding: 14, backgroundColor: C.mist }}><DrawingView drawing={views.space} label={`${plan.name} in 3D`} /></View>
      {picture(views.plan, `${plan.name} floor plan`, 330)}
      <View style={{ gap: 10 }}>
        <Text style={[styles.label, { paddingLeft: 4 }]}>Walls</Text>
        {views.walls.map((v) => <View key={v.w}>{picture(v.drawing, `${v.name} from the front`, 220)}</View>)}
      </View>
      <View style={{ gap: 8 }}>
        <Text style={[styles.label, { paddingLeft: 4 }]}>Style: {finishName(views.scene.finish)}</Text>
        <Palettes chosen={style} onPick={setStyle} />
      </View>
      <Group>
        <Row name="Room" value={`${formatLength(width, market)} × ${formatLength(depth, market)}`} />
        <Row name="Floor" value={formatArea(areas(made.room).floor, market)} />
        <Row name="Cabinets and appliances" value={String(made.items.length)} />
        {notes.map((n) => <Row key={n.text} name="Suggestion" note={n.text} />)}
      </Group>
      <Body tone="soft" size={13}>This is a starting point. Once it is open you can set your own room size, move the door and window, and change every cabinet. The Check tab points out anything that no longer fits.</Body>
    </Page>
  )
}
