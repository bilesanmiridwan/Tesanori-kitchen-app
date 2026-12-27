import { router } from 'expo-router'
import { Pressable, Text, View } from 'react-native'
import type { Design } from '../core/layout'
import { steps } from '../core/progress'
import { Icon } from './Icon'
import { C, F } from './kit'

const PATHS = { room: '/room/[id]', cabinets: '/design/[id]', materials: '/board/[id]', quote: '/quote/[id]' } as const

/** Where a kitchen has got to, and one tap to the next thing it needs. */
export function Steps({ design }: { design: Design }) {
  const all = steps(design)
  const next = all.find((s) => !s.done)
  return (
    <View style={{ gap: 10, paddingHorizontal: 18, paddingBottom: 18 }}>
      <View accessible accessibilityLabel={all.map((s) => `${s.label}: ${s.done ? 'done' : 'to do'}`).join('. ')} style={{ flexDirection: 'row', gap: 6 }}>
        {all.map((s) => (
          <View key={s.key} style={{ flex: 1, gap: 6 }}>
            <View style={{ height: 4, borderRadius: 2, backgroundColor: s.done ? C.peach : 'rgba(242,239,231,0.22)' }} />
            <Text style={{ fontFamily: s === next ? F.bold : F.sans, fontSize: 12, lineHeight: 16, color: s.done || s === next ? C.paper : C.sage }}>{s.label}</Text>
          </View>
        ))}
      </View>
      {next ? (
        <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: PATHS[next.key], params: { id: design.id } })} style={({ pressed }) => ({ minHeight: 48, borderRadius: 24, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: C.paper, opacity: pressed ? 0.85 : 1 })}>
          <Text style={{ fontFamily: F.medium, fontSize: 15, color: C.ink }}>{next.todo}</Text>
          <Icon name="next" size={18} />
        </Pressable>
      ) : null}
    </View>
  )
}
