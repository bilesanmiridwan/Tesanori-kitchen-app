import { router } from 'expo-router'
import { useMemo, useState } from 'react'
import { View } from 'react-native'
import { planDrawing } from '../core/drawing'
import { presetFinish } from '../core/materials'
import { DEFAULT_HEIGHT, shapeRoom, type Shape } from '../core/room'
import { formatLength } from '../core/units'
import { useStore } from '../state/store'
import { DrawingView } from '../ui/DrawingView'
import { Body, Button, Choice, LengthField, Title } from '../ui/kit'
import { Page } from '../ui/Screen'

export default function Measure() {
  const { market, create } = useStore()
  const [shape, setShape] = useState<Shape>('rectangle')
  const [size, setSize] = useState({ width: 4000, depth: 3400, height: DEFAULT_HEIGHT })
  const room = useMemo(() => shapeRoom(shape, size.width, size.depth, size.height), [shape, size])
  const drawing = useMemo(() => planDrawing({ room, items: [], market, finish: presetFinish('forest-oak') }), [room, market])
  const set = (key: keyof typeof size, min: number, max: number) => (mm: number) => {
    if (mm < min || mm > max) return `Use ${formatLength(min, market)} to ${formatLength(max, market)}.`
    setSize((s) => ({ ...s, [key]: mm }))
    return null
  }
  return (
    <Page step="Room">
      <Title>What shape is the room?</Title>
      <Choice<Shape> label="Room shape" value={shape} onChange={setShape} options={[{ value: 'rectangle', label: 'Rectangle' }, { value: 'l', label: 'L-shape' }, { value: 'u', label: 'U-shape' }]} />
      <View style={{ height: 280 }}><DrawingView drawing={drawing} label="Room outline with wall lengths" /></View>
      <Body tone="soft">Measure wall to wall at the widest points. You can set every wall, door and window next.</Body>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
        <LengthField label="Width" value={size.width} market={market} onChange={set('width', 1500, 15000)} style={{ flexGrow: 1, flexBasis: 150 }} />
        <LengthField label="Depth" value={size.depth} market={market} onChange={set('depth', 1500, 15000)} style={{ flexGrow: 1, flexBasis: 150 }} />
        <LengthField label="Ceiling height" value={size.height} market={market} onChange={set('height', 2200, 5000)} style={{ flexGrow: 1, flexBasis: 150 }} />
      </View>
      <Button label="Continue" onPress={() => router.replace({ pathname: '/room/[id]', params: { id: create(room) } })} />
    </Page>
  )
}
