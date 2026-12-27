import { router } from 'expo-router'
import { useMemo } from 'react'
import { Pressable, Text, View } from 'react-native'
import { bestTurn, cropped, spaceDrawing } from '../core/drawing'
import type { Starter } from '../core/starters'
import { formatArea } from '../core/units'
import { useStore } from '../state/store'
import { DrawingView } from './DrawingView'
import { C, F } from './kit'

/** A finished kitchen. Tapping it makes a copy and opens that in 3D. */
export function StarterCard({ starter, replace }: { starter: Starter; replace?: boolean }) {
  const { market, create } = useStore()
  const drawing = useMemo(() => {
    const scene = { ...starter, market }
    return cropped(spaceDrawing(scene, bestTurn(scene), 32).shapes)
  }, [starter, market])
  const go = () => {
    const to = { pathname: '/design/[id]', params: { id: create(starter.room, starter) } } as const
    if (replace) router.replace(to)
    else router.push(to)
  }
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Start from ${starter.name}, ${formatArea(starter.floor, market)}`} onPress={go} style={({ pressed }) => ({ gap: 6, opacity: pressed ? 0.8 : 1 })}>
      <View style={{ height: 128, padding: 10, borderRadius: 18, backgroundColor: C.mist }}><DrawingView drawing={drawing} label="" /></View>
      <View style={{ paddingHorizontal: 4 }}>
        <Text style={{ fontFamily: F.medium, fontSize: 14, lineHeight: 19, color: C.ink }}>{starter.name}</Text>
        <Text style={{ fontFamily: F.sans, fontSize: 13, lineHeight: 18, color: C.soft }}>{formatArea(starter.floor, market)}</Text>
      </View>
    </Pressable>
  )
}
