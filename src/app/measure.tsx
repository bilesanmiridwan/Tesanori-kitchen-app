import { router } from 'expo-router'
import { useMemo, useState } from 'react'
import { View } from 'react-native'
import { planDrawing } from '../core/drawing'
import { presetFinish } from '../core/materials'
import { DEFAULT_HEIGHT, shapeRoom, type Shape } from '../core/room'
import { formatLength } from '../core/units'
import { useStore } from '../state/store'
import { DrawingView } from '../ui/DrawingView'
import { Body, Choice, LengthField, styles } from '../ui/kit'
import { Workspace } from '../ui/Screen'

export default function Measure() {
  const { market, create } = useStore()
  const [shape, setShape] = useState<Shape>('rectangle')
  const [size, setSize] = useState({ width: 4000, depth: 3400, height: DEFAULT_HEIGHT })
  const room = useMemo(() => shapeRoom(shape, size.width, size.depth, size.height), [shape, size])
  const drawing = useMemo(() => planDrawing({ room, items: [], market, finish: presetFinish('forest-oak') }, { sheet: 'green' }), [room, market])
  const set = (key: keyof typeof size, min: number, max: number) => (mm: number) => {
    if (mm < min || mm > max) return `Use ${formatLength(min, market)} to ${formatLength(max, market)}.`
    setSize((s) => ({ ...s, [key]: mm }))
    return null
  }
  const half = { flexGrow: 1, flexBasis: 130 }
  return (
    <Workspace title="New kitchen" panel="measure" canvas={<DrawingView drawing={drawing} label="Room outline with wall lengths" />} next={{ label: 'Next', onPress: () => router.replace({ pathname: '/room/[id]', params: { id: create(room) } }) }}>
      <Choice<Shape> label="Room shape" value={shape} onChange={setShape} options={[{ value: 'rectangle', label: 'Rectangle' }, { value: 'l', label: 'L-shape' }, { value: 'u', label: 'U-shape' }]} />
      <View style={styles.fields}>
        <LengthField label="Width" value={size.width} market={market} onChange={set('width', 1500, 15000)} style={half} />
        <LengthField label="Depth" value={size.depth} market={market} onChange={set('depth', 1500, 15000)} style={half} />
        <LengthField label="Ceiling height" value={size.height} market={market} onChange={set('height', 2200, 5000)} style={half} />
      </View>
      <Body tone="soft" size={13}>Measure wall to wall at the widest points. Doors and windows come next.</Body>
    </Workspace>
  )
}
