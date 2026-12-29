import { router } from 'expo-router'
import { useState } from 'react'
import { useWindowDimensions, View } from 'react-native'
import { LOOKS } from '../../core/looks'
import { useStore } from '../../state/store'
import { Body, Choice } from '../../ui/kit'
import { LookCard } from '../../ui/Looks'
import { TabPage } from '../../ui/Screen'

/** Kitchen looks by the studio. */
export default function Inspiration() {
  const { ready, liked } = useStore()
  const wide = useWindowDimensions().width >= 760
  const [show, setShow] = useState<'all' | 'liked'>('all')
  const list = LOOKS.filter((l) => show === 'all' || liked.includes(l.key))
  if (!ready) return null
  return (
    <TabPage title="Inspiration">
      <Body tone="soft">Kitchen looks by TESANORI. Open one to see what it is made of, then put it on your kitchen or start a new one.</Body>
      <Choice label="Show" value={show} onChange={setShow} options={[{ value: 'all', label: 'All looks' }, { value: 'liked', label: `Favourites (${liked.length})` }]} />
      {list.length ? null : <Body tone="soft">No favourites yet. Tap the heart on a look to keep it here.</Body>}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 28, columnGap: 20 }}>
        {list.map((look) => <View key={look.key} style={{ width: wide ? '48%' : '100%' }}><LookCard look={look} onPress={() => router.push({ pathname: '/look/[key]', params: { key: look.key } })} /></View>)}
      </View>
    </TabPage>
  )
}
