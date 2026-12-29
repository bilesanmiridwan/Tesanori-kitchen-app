import { router, useLocalSearchParams } from 'expo-router'
import { useMemo, useState } from 'react'
import { Pressable, Text, useWindowDimensions, View } from 'react-native'
import { addCustom, inZone, setZone, type Paint } from '../../core/assign'
import { callouts, closeUp, type Drawing, type Mark } from '../../core/drawing'
import { layout, LAYOUTS, type LayoutKey } from '../../core/layouts'
import { LOOKS, type Look } from '../../core/looks'
import { CATEGORIES, choice, presetFinish, SLOTS, valueLabel, zoneValue, type Custom, type Finish, type Part, type Slot } from '../../core/materials'
import { useStore } from '../../state/store'
import { DrawingView } from '../../ui/DrawingView'
import { Icon } from '../../ui/Icon'
import { Body, Button, C, Choice, F, Group, Row, Title } from '../../ui/kit'
import { Heart, hero, styled } from '../../ui/Looks'
import { CustomForm, SurfaceEditor, Tile } from '../../ui/Picker'
import { Page, Popup } from '../../ui/Screen'

export default function LookScreen() {
  const { key } = useLocalSearchParams<{ key: string }>()
  const { ready } = useStore()
  const look = LOOKS.find((l) => l.key === key)
  if (!ready) return null
  return look ? <Detail key={look.key} look={look} /> : <Page title="Look not found" footer={<Button label="See all looks" onPress={() => router.replace('/inspiration')} />}><Body tone="soft">This look is no longer here.</Body></Page>
}

const ORDER: Mark[] = ['lower', 'island', 'upper', 'tall', 'worktop', 'splashback', 'pull', 'tap']
const partOf = (slot: Slot | 'pull'): Part => (slot === 'pull' || slot === 'worktop' || slot === 'splashback' ? slot : 'front')

/** Moves numbers off each other when their surfaces are close together. */
function apart<T extends { at: { x: number; y: number } }>(list: T[], gap: number): T[] {
  const out = list.map((m) => ({ ...m, at: { ...m.at } }))
  for (let round = 0; round < 12; round++) for (const [i, a] of out.entries()) for (const b of out.slice(i + 1)) {
    const [dx, dy] = [b.at.x - a.at.x || 1, b.at.y - a.at.y]
    const far = Math.hypot(dx, dy)
    if (far >= gap) continue
    const push = (gap - far) / 2 / far
    a.at.x -= dx * push; a.at.y -= dy * push; b.at.x += dx * push; b.at.y += dy * push
  }
  return out
}

function Detail({ look }: { look: Look }) {
  const { market, designs, create, setOffer } = useStore()
  const wide = useWindowDimensions().width >= 700
  const [finish, setFinish] = useState<Finish>(() => presetFinish(look.key))
  const [plan, setPlan] = useState<LayoutKey>(look.shown)
  const [island, setIsland] = useState(true)
  const [chosen, setChosen] = useState<Mark | null>(null)
  const [open, setOpen] = useState<Mark | null>(null)
  const [choosing, setChoosing] = useState(false)
  const canIsland = layout(market, plan, true) !== null
  const scene = useMemo(() => styled(market, plan, island, finish), [market, plan, island, finish])
  const { picture, marks } = useMemo(() => {
    const drawn = hero(scene)
    const found = callouts(drawn).sort((a, b) => ORDER.indexOf(a.key) - ORDER.indexOf(b.key))
    return { picture: drawn, marks: found.map((m, i) => ({ ...m, n: i + 1 })) }
  }, [scene])
  const tapChoice = finish.customs?.find((c) => c.category === 'tap')
  const rows = marks.map((m) => {
    if (m.key === 'tap') return { ...m, label: CATEGORIES.tap, name: tapChoice?.name ?? 'Not in the catalogue yet', note: tapChoice ? 'Your own choice' : 'Add the tap you want.' }
    const v = valueLabel(finish, partOf(m.key), zoneValue(finish, m.key))
    return { ...m, label: m.key === 'pull' ? 'Handles' : SLOTS[m.key], name: v.name, note: v.note }
  })
  const now = rows.find((r) => r.key === open)
  const views = (['worktop', 'pull', 'splashback'] as const).flatMap((k) => marks.filter((m) => m.key === k)).map((m) => closeUp(picture, m.at, 1500, 1100))
  const press = (key: Mark) => { setChosen(key); setOpen(key) }

  const changed = JSON.stringify(finish) !== JSON.stringify(presetFinish(look.key))
  const name = changed ? `${look.name}, your version` : look.name
  const apply = (id: string) => {
    const kitchen = designs.find((d) => d.id === id)
    if (!kitchen) return
    // The kitchen keeps its own fittings and additions. Only surfaces and handles come from the look.
    const { drawers, hinges, lift, fit } = kitchen.finish
    const customs = [...(kitchen.finish.customs ?? []).filter((c) => !finish.customs?.some((x) => x.id === c.id)), ...(finish.customs ?? [])]
    setChoosing(false)
    setOffer({ id, name, finish: { ...finish, drawers, hinges, lift, ...(fit ? { fit } : null), ...(customs.length ? { customs } : null) } })
    router.push({ pathname: '/design/[id]', params: { id } })
  }
  const start = () => router.push({ pathname: '/design/[id]', params: { id: create(scene.room, { items: scene.items, finish, name: `${look.name} kitchen` }) } })
  const Dots = ({ drawing }: { drawing: Drawing }) => {
    const { box } = drawing
    return apart(marks, box.width * (drawing === picture ? 0.085 : wide ? 0.17 : 0.1)).map((m) => {
      const [x, y] = [(m.at.x - box.x) / box.width, (m.at.y - box.y) / box.height]
      if (x < 0.06 || x > 0.94 || y < 0.06 || y > 0.94) return null
      const on = chosen === m.key
      const size = on ? 36 : 30
      return (
        <Pressable key={m.key} testID={`mark-${m.key}`} accessibilityRole="button" accessibilityLabel={`${m.n}. ${rows.find((r) => r.key === m.key)!.label}: ${rows.find((r) => r.key === m.key)!.name}`} accessibilityState={{ selected: on }} onPress={() => press(m.key)} style={{ position: 'absolute', left: `${x * 100}%`, top: `${y * 100}%`, width: 44, height: 44, marginLeft: -22, marginTop: -22, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? C.terracotta : C.paper, borderWidth: 1.5, borderColor: on ? C.paper : C.ink }}><Text style={{ fontFamily: F.bold, fontSize: 13, color: on ? C.white : C.ink }}>{m.n}</Text></View>
        </Pressable>
      )
    })
  }
  const framed = (drawing: Drawing, label: string) => (
    <View style={{ width: '100%', aspectRatio: drawing.box.width / drawing.box.height }}><DrawingView drawing={drawing} label={label} /><Dots drawing={drawing} /></View>
  )
  return (
    <Page
      title={look.name}
      footer={
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button style={{ flex: 1, paddingHorizontal: 10 }} kind="line" label="Apply finishes" hint="Shows this look on a kitchen you already have. Nothing moves." onPress={() => (designs.length === 1 ? apply(designs[0]!.id) : setChoosing(true))} />
          <Button style={{ flex: 1, paddingHorizontal: 10 }} label="Start from layout" hint="Makes a new kitchen with this look and the layout shown" onPress={start} />
        </View>
      }
    >
      <View style={{ borderRadius: 24, padding: 14, backgroundColor: C.mist }}>{framed(picture, `${look.name} in 3D`)}</View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1, gap: 4 }}><Title level={2}>{look.style}</Title><Body tone="soft">{look.about}</Body></View>
        <Heart look={look} light />
      </View>
      <View style={{ gap: 10 }}>
        <Choice<LayoutKey> label="Layout" value={plan} onChange={setPlan} options={LAYOUTS.map((l) => ({ value: l.key, label: l.name }))} />
        {canIsland ? <Choice label="Island" value={island ? 'yes' : 'no'} onChange={(v) => setIsland(v === 'yes')} options={[{ value: 'yes', label: 'With island' }, { value: 'no', label: 'No island' }]} /> : null}
        <Body tone="soft" size={13}>The look stays the same on any layout.</Body>
      </View>
      <View style={{ flexDirection: wide ? 'row' : 'column', gap: 10 }}>
        {views.map((v, i) => <View key={i} style={{ flex: wide ? 1 : undefined, borderRadius: 18, overflow: 'hidden', backgroundColor: C.mist }}>{framed(v, `Detail ${i + 1}`)}</View>)}
      </View>
      <Group title="Materials and fixtures">
        {rows.map((r) => {
          const on = chosen === r.key
          return (
            <View key={r.key} style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: on ? C.stone : undefined }}>
              <Pressable testID={`row-${r.key}`} accessibilityRole="button" accessibilityLabel={`Show ${r.label.toLowerCase()} in the picture: ${r.name}`} accessibilityState={{ selected: on }} onPress={() => setChosen(on ? null : r.key)} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 }}>
                <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? C.terracotta : C.stone }}><Text style={{ fontFamily: F.bold, fontSize: 13, color: on ? C.white : C.ink }}>{r.n}</Text></View>
                {r.key === 'tap' ? null : <Tile finish={finish} part={partOf(r.key)} value={zoneValue(finish, r.key)} size={44} />}
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: F.sans, fontSize: 12, lineHeight: 16, color: C.soft }}>{r.label}</Text>
                  <Text style={{ fontFamily: F.medium, fontSize: 16, lineHeight: 21, color: C.ink }}>{r.name}</Text>
                  <Text style={{ fontFamily: F.sans, fontSize: 12, lineHeight: 16, color: C.soft }}>{r.note}</Text>
                </View>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={`Change ${r.label.toLowerCase()}`} onPress={() => press(r.key)} style={{ width: 52, height: 52, alignItems: 'center', justifyContent: 'center' }}><Icon name="next" size={18} color={C.soft} /></Pressable>
            </View>
          )
        })}
      </Group>
      <Body tone="soft" size={13}>These are drawings by TESANORI, not photographs. Colours are averages and the grain is sketched, so look at a real sample before you decide.</Body>

      <Popup title={now?.label ?? ''} open={open !== null} onClose={() => setOpen(null)}>
        {open === 'tap' ? <CustomForm category="tap" market={market} onSave={(c) => { setFinish(addCustom({ ...finish, customs: finish.customs?.filter((x) => x.category !== 'tap') }, c)); setOpen(null) }} /> : null}
        {open && open !== 'tap' ? <LookSurface key={open} scene={scene} slot={open} onUse={(next) => { setFinish(next); setOpen(null) }} onKeep={() => setOpen(null)} /> : null}
      </Popup>
      <Popup title="Apply finishes" open={choosing} onClose={() => setChoosing(false)}>
        {designs.length ? (
          <>
            <Body tone="soft" size={14}>Pick a kitchen. You see the look on it first, and nothing is saved until you agree. Cabinets keep their place and size.</Body>
            <Group>{designs.map((d) => <Row key={d.id} icon="kitchens" name={d.name} note={`${d.items.length} ${d.items.length === 1 ? 'item' : 'items'}`} onPress={() => apply(d.id)} />)}</Group>
          </>
        ) : <><Body tone="soft">You have no kitchen yet. Start one from the layout shown here, or measure your own room.</Body><Button label="Start from layout" onPress={() => { setChoosing(false); start() }} /></>}
      </Popup>
    </Page>
  )
}

function LookSurface({ scene, slot, onUse, onKeep }: { scene: ReturnType<typeof styled>; slot: Slot | 'pull'; onUse: (next: Finish) => void; onKeep: () => void }) {
  const { finish, items, market, room } = scene
  const place = useMemo(() => ({ room, market }), [room, market])
  const change = (next: string, custom?: Custom): Paint => ({ finish: setZone(custom ? addCustom(finish, custom) : finish, slot, next), items })
  return <SurfaceEditor place={place} paint={{ finish, items }} part={partOf(slot)} slot={slot} value={slot === 'pull' ? zoneValue(finish, 'pull') : choice(finish, slot)} on={inZone(market, items, slot).all} change={change} onKeep={onKeep} onUse={(next) => onUse(next.finish)} />
}
