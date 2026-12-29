import { useMemo } from 'react'
import { Pressable, Text, View } from 'react-native'
import { bestTurn, cropped, spaceDrawing, type Drawing } from '../core/drawing'
import { layout, type LayoutKey } from '../core/layouts'
import type { Look } from '../core/looks'
import { presetFinish, type Finish } from '../core/materials'
import { strip } from '../core/mood'
import type { Market } from '../core/units'
import { useStore } from '../state/store'
import { DrawingView } from './DrawingView'
import { Icon } from './Icon'
import { C, F } from './kit'

/** Any style on any layout, drawn from the same cabinets the project would start with. */
export function styled(market: Market, key: LayoutKey, island: boolean, finish: Finish) {
  const l = layout(market, key, island) ?? layout(market, key)!
  return { room: l.room, items: l.items, market, finish }
}
export function hero(scene: ReturnType<typeof styled>): Drawing {
  return cropped(spaceDrawing(scene, bestTurn(scene), 28, { rich: true }).shapes)
}

export function Heart({ look, light }: { look: Look; light?: boolean }) {
  const { liked, like } = useStore()
  const on = liked.includes(look.key)
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={on ? `Remove ${look.name} from favourites` : `Add ${look.name} to favourites`} onPress={() => like(look.key)} style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: light ? C.stone : C.paper, opacity: pressed ? 0.7 : 1 })}>
      <Icon name="heart" size={22} color={on ? C.terracotta : C.ink} fill={on ? C.terracotta : undefined} />
    </Pressable>
  )
}

/** A look in the gallery: its kitchen, name, style and main materials. */
export function LookCard({ look, onPress }: { look: Look; onPress: () => void }) {
  const { market } = useStore()
  const finish = useMemo(() => presetFinish(look.key), [look.key])
  const drawing = useMemo(() => hero(styled(market, look.shown, true, finish)), [market, look.shown, finish])
  return (
    <View>
      <Pressable accessibilityRole="button" accessibilityLabel={`${look.name}. ${look.style}. ${look.mood}`} onPress={onPress} style={({ pressed }) => ({ gap: 12, opacity: pressed ? 0.85 : 1 })}>
        <View style={{ borderRadius: 24, overflow: 'hidden', backgroundColor: C.mist }}>
          <View style={{ height: 270, padding: 14 }}><DrawingView drawing={drawing} label="" /></View>
          <View style={{ flexDirection: 'row', height: 40 }}>{strip(finish).map((s) => <View key={s.key} style={{ flex: 1, backgroundColor: s.color }} />)}</View>
        </View>
        <View style={{ paddingHorizontal: 4, gap: 4 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <Text style={{ fontFamily: F.serif, fontSize: 28, lineHeight: 32, color: C.ink }}>{look.name}</Text>
            <View style={{ paddingHorizontal: 12, height: 28, borderRadius: 14, justifyContent: 'center', backgroundColor: C.stone }}><Text style={{ fontFamily: F.medium, fontSize: 12, color: C.ink }}>{look.style}</Text></View>
          </View>
          <Text style={{ fontFamily: F.sans, fontSize: 14, lineHeight: 21, color: C.soft }}>{look.mood}</Text>
        </View>
      </Pressable>
      <View style={{ position: 'absolute', right: 12, top: 12 }}><Heart look={look} /></View>
    </View>
  )
}
