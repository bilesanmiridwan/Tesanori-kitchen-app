import { router } from 'expo-router'
import { useMemo, useState } from 'react'
import { Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native'
import { bestTurn, cropped, spaceDrawing } from '../../core/drawing'
import { addItem, suggest, type Design } from '../../core/layout'
import { presetFinish } from '../../core/materials'
import { addOpening, shapeRoom } from '../../core/room'
import { starters } from '../../core/starters'
import { MARKETS, type Market } from '../../core/units'
import { shareDesign } from '../../share'
import { useStore } from '../../state/store'
import { LineToLight, Masthead, Seal } from '../../ui/Brand'
import { DrawingView } from '../../ui/DrawingView'
import { Icon } from '../../ui/Icon'
import { Body, Button, C, F, Field, Group, Notice, Row, Title } from '../../ui/kit'
import { Popup, TabPage } from '../../ui/Screen'
import { StarterCard } from '../../ui/Starters'
import { Steps } from '../../ui/Steps'

export default function Kitchens() {
  const { ready, market, designs, update, remove } = useStore()
  const wide = useWindowDimensions().width >= 700
  const [menu, setMenu] = useState<{ design: Design; step: 'menu' | 'rename' | 'delete' } | null>(null)
  const [name, setName] = useState('')
  const [note, setNote] = useState<string>()

  const start = () => router.navigate('/create')
  const share = async (design: Design) => {
    try {
      const done = await shareDesign(design)
      if (done === 'copied') setNote('Link copied. Paste it in a message: whoever opens it gets their own copy.')
      else close()
    } catch {
      setNote('The link could not be copied. Try again.')
    }
  }
  const more = (design: Design) => {
    setNote(undefined)
    setName(design.name)
    setMenu({ design, step: 'menu' })
  }
  const close = () => setMenu(null)
  const rename = () => {
    if (menu && name.trim()) update(menu.design.id, { name: name.trim() })
    close()
  }
  const [latest, ...rest] = designs

  return (
    <View style={{ flex: 1, backgroundColor: C.paper }}>
      {!ready ? null : latest ? (
        <TabPage title="Kitchens" end={<Seal size={62} />}>
          <Saved design={latest} big onMore={() => more(latest)} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
            {rest.map((d) => <View key={d.id} style={{ width: wide ? '31.5%' : '47.5%' }}><Saved design={d} onMore={() => more(d)} /></View>)}
          </View>
          <View style={{ gap: 10 }}>
            <Title size={24} level={2}>Finished kitchens to start from</Title>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16, flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }}>
              {starters(market).map((s) => <View key={s.key} style={{ width: 176 }}><StarterCard starter={s} /></View>)}
            </ScrollView>
          </View>
        </TabPage>
      ) : <Welcome market={market} onStart={start} />}
      {latest ? <View style={{ position: 'absolute', right: 16, bottom: 16 }}><Button icon="plus" label="New kitchen" onPress={start} /></View> : null}

      <Popup title={menu?.step === 'rename' ? 'Rename' : menu?.step === 'delete' ? 'Delete kitchen?' : (menu?.design.name ?? '')} open={menu !== null} onClose={close}>
        {menu?.step === 'menu' ? (
          <>
          {note ? <Notice>{note}</Notice> : null}
          <Group>
            <Row icon="share" name="Share" note="Send a link to this kitchen." onPress={() => share(menu.design)} />
            <Row icon="colours" name="Materials" note="Confirm or change what it is made of." onPress={() => { close(); router.push({ pathname: '/board/[id]', params: { id: menu.design.id } }) }} />
            <Row icon="edit" name="Rename" onPress={() => setMenu({ ...menu, step: 'rename' })} />
            <Row icon="trash" name="Delete" onPress={() => setMenu({ ...menu, step: 'delete' })} />
          </Group>
          </>
        ) : null}
        {menu?.step === 'rename' ? <><Field label="Name" value={name} onChangeText={setName} autoFocus selectTextOnFocus maxLength={60} returnKeyType="done" onSubmitEditing={rename} /><Button label="Save" disabled={!name.trim()} onPress={rename} /></> : null}
        {menu?.step === 'delete' ? <><Body>“{menu.design.name}” will be removed from this device. This cannot be undone.</Body><Button label="Delete" onPress={() => { remove(menu.design.id); close() }} /><Button kind="line" label="Keep it" onPress={close} /></> : null}
      </Popup>
    </View>
  )
}

/** Shown once, before there is anything to come back to. */
function Welcome({ market, onStart }: { market: Market; onStart: () => void }) {
  const { width, height } = useWindowDimensions()
  const drawing = useMemo(() => {
    const base = shapeRoom('rectangle', 5200, 3600)
    const room = addOpening(base, 0, 'window', { width: 1800, height: 1100, sill: 1100 }) ?? base
    const items = suggest(room, market)
    const island = addItem(room, market, items, 'island')
    const scene = { room, items: island ? [...items, island] : items, market, finish: presetFinish('forest-oak') }
    return cropped(spaceDrawing(scene, bestTurn(scene), 30).shapes)
  }, [market])
  return (
    <View style={{ flex: 1, backgroundColor: C.mist, padding: 20, paddingTop: 56, gap: 12 }}>
      <Masthead rows={['Tesanori', 'Kitchen']} hand="Spaces that belong" size={Math.min(width * 0.2, height * 0.12, 120)} />
      <View style={{ flex: 1 }}><LineToLight drawing={drawing} lit field={C.mist} ink={C.ink} label="Example kitchen with an island, drawn in 3D" /></View>
      <View style={{ width: '100%', maxWidth: 480, alignSelf: 'center', gap: 14 }}>
        <Body center>Measure your room, design the kitchen, then ask us for a quote.</Body>
        <Button label="Start your kitchen" onPress={onStart} />
      </View>
    </View>
  )
}

function Saved({ design, big, onMore }: { design: Design; big?: boolean; onMore: () => void }) {
  const drawing = useMemo(() => cropped(spaceDrawing(design, bestTurn(design), 32).shapes), [design])
  const go = () => router.push({ pathname: design.items.length ? '/design/[id]' : '/room/[id]', params: { id: design.id } })
  return (
    <View style={{ backgroundColor: C.green, borderRadius: big ? 24 : 20, overflow: 'hidden' }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Open ${design.name}`} onPress={go} style={({ pressed }) => ({ padding: big ? 18 : 12, gap: 10, opacity: pressed ? 0.85 : 1 })}>
        <View style={{ height: big ? 230 : 108 }}><DrawingView drawing={drawing} label="" /></View>
        <View style={{ paddingRight: 40, gap: 2 }}>
          <Text numberOfLines={big ? 2 : 1} style={{ fontFamily: F.serif, fontSize: big ? 30 : 20, lineHeight: big ? 32 : 24, color: C.paper }}>{design.name}</Text>
          <Text numberOfLines={1} style={{ fontFamily: F.sans, fontSize: 13, lineHeight: 18, color: C.sage }}>{big ? `${MARKETS[design.market].name}, ` : ''}{design.items.length} {design.items.length === 1 ? 'item' : 'items'}</Text>
        </View>
      </Pressable>
      {big ? <Steps design={design} /> : null}
      <Pressable accessibilityRole="button" accessibilityLabel={`More for ${design.name}`} onPress={onMore} style={{ position: 'absolute', right: big ? 10 : 4, ...(big ? { top: 258 } : { bottom: 10 }), width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name="more" color={C.paper} /></Pressable>
    </View>
  )
}
