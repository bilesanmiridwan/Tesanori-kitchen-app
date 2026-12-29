import { router, useLocalSearchParams } from 'expo-router'
import { useMemo, useState, type ReactNode } from 'react'
import { Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native'
import { bestTurn, cropped, luminance, spaceDrawing } from '../../core/drawing'
import type { Design } from '../../core/layout'
import { choice, decor, DRAWERS, finishName, HINGES, liftsFor, SLOTS, slotsIn, withBoard, type Finish, type Slot } from '../../core/materials'
import { decisions, type ChoiceKey, type Decision } from '../../core/progress'
import { saveSpec } from '../../spec'
import { useStore } from '../../state/store'
import { DrawingView } from '../../ui/DrawingView'
import { BoardPicker } from '../../ui/Finishes'
import { Icon } from '../../ui/Icon'
import { Body, Button, C, F, Group, Notice, Row, Title } from '../../ui/kit'
import { Missing, Page, Popup } from '../../ui/Screen'

export default function BoardScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const design = useStore().designs.find((d) => d.id === id)
  return design ? <Board design={design} /> : <Missing />
}

/** Everything the kitchen is made of on one page. Each choice is confirmed or changed here. */
function Board({ design }: { design: Design }) {
  const { update } = useStore()
  const { finish } = design
  const [editing, setEditing] = useState<ChoiceKey | null>(null)
  const [message, setMessage] = useState<string>()
  const all = decisions(design)
  const extra = slotsIn(design.items).filter((s) => s === 'island' || s === 'tall')
  const sure = all.filter((d) => d.sure).length
  const picture = useMemo(() => cropped(spaceDrawing(design, bestTurn(design), 32).shapes), [design])

  const confirm = (next: Finish, key: ChoiceKey) => {
    setEditing(null)
    update(design.id, { finish: next, sure: { ...design.sure, [key]: choice(next, key) } })
  }
  const toggle = ({ key, sure: on }: Decision) => update(design.id, { sure: { ...design.sure, [key]: on ? undefined : choice(finish, key) } })
  const save = async () => {
    setMessage(undefined)
    try {
      await saveSpec(design)
    } catch {
      setMessage('The PDF did not open. Allow pop-ups for this page, then try again.')
    }
  }

  return (
    <Page
      title="Materials"
      footer={
        <>
          {message ? <Notice>{message}</Notice> : null}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button style={{ flex: 1 }} kind="line" label="Save as PDF" hint="Plan, wall drawings and materials" onPress={save} />
            <Button style={{ flex: 1 }} label="Quote" onPress={() => router.push({ pathname: '/quote/[id]', params: { id: design.id } })} />
          </View>
        </>
      }
    >
      <View style={{ gap: 8 }}>
        <View style={{ backgroundColor: C.green, borderRadius: 24, padding: 14, height: 220 }}><DrawingView drawing={picture} label={`${design.name} in 3D`} /></View>
        <View style={{ height: 230, flexDirection: 'row', gap: 8 }}>
          <Sample slot="upper" finish={finish} flex={1} onPress={() => setEditing('upper')} />
          <View style={{ flex: 1.5, gap: 8 }}>
            <Sample slot="worktop" finish={finish} flex={1} onPress={() => setEditing('worktop')} />
            <View style={{ flex: 1.5, flexDirection: 'row', gap: 8 }}>
              <Sample slot="lower" finish={finish} flex={1.1} onPress={() => setEditing('lower')} />
              <Sample slot="splashback" finish={finish} flex={1} onPress={() => setEditing('splashback')} />
            </View>
          </View>
        </View>
        {extra.length ? <View style={{ height: 84, flexDirection: 'row', gap: 8 }}>{extra.map((slot) => <Sample key={slot} slot={slot} finish={finish} flex={1} onPress={() => setEditing(slot)} />)}</View> : null}
      </View>

      <View style={{ gap: 10 }}>
        <Title level={2}>{finishName(finish)}</Title>
        <Body tone="soft" size={14}>{sure === all.length ? 'Every choice is confirmed. Your quote will be based on these.' : `${sure} of ${all.length} confirmed. Tap a choice to change it, or confirm it when you are happy.`}</Body>
        <View accessible accessibilityRole="progressbar" accessibilityLabel={`${sure} of ${all.length} confirmed`} style={{ height: 4, borderRadius: 2, backgroundColor: C.stone, overflow: 'hidden' }}><View style={{ height: 4, width: `${(sure / all.length) * 100}%`, backgroundColor: C.terracotta }} /></View>
      </View>
      <Group>
        {all.map((d) => (
          <View key={d.key} style={{ flexDirection: 'row', alignItems: 'center', paddingRight: 12 }}>
            <Pressable accessibilityRole="button" accessibilityLabel={`Change ${d.label.toLowerCase()}: ${d.name}`} onPress={() => setEditing(d.key)} style={({ pressed }) => ({ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, opacity: pressed ? 0.7 : 1 })}>
              <View style={{ width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: C.line, backgroundColor: d.slot ? decor(finish[d.slot]).color : C.paper }}>{d.slot ? null : <Icon name="fittings" size={20} color={C.green} />}</View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: F.sans, fontSize: 12, lineHeight: 16, color: C.soft }}>{d.label}</Text>
                <Text style={{ fontFamily: F.medium, fontSize: 16, lineHeight: 21, color: C.ink }}>{d.name}</Text>
                <Text style={{ fontFamily: F.sans, fontSize: 12, lineHeight: 16, color: C.soft }}>{d.note}</Text>
              </View>
            </Pressable>
            <Pressable accessibilityRole="checkbox" accessibilityLabel={`Confirm ${d.label.toLowerCase()}`} accessibilityState={{ checked: d.sure }} aria-checked={d.sure} onPress={() => toggle(d)} style={{ minHeight: 44, minWidth: 92, justifyContent: 'center' }}>
              <View style={{ height: 34, borderRadius: 17, borderWidth: 1, borderColor: d.sure ? C.green : C.line, backgroundColor: d.sure ? C.green : 'transparent', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 }}>
                <Text style={{ fontFamily: F.medium, fontSize: 13, color: d.sure ? C.paper : C.ink }}>{d.sure ? 'Confirmed' : 'Confirm'}</Text>
              </View>
            </Pressable>
          </View>
        ))}
      </Group>
      <Body tone="soft" size={13}>Screens show the average colour only, without grain. Look at a real sample before you decide.</Body>
      <Editor design={design} editing={editing} onClose={() => setEditing(null)} onPick={confirm} />
    </Page>
  )
}

function Sample({ slot, finish, flex, onPress }: { slot: Slot; finish: Finish; flex: number; onPress: () => void }) {
  const { color, name } = decor(finish[slot])
  const ink = luminance(color) > 120 ? C.ink : C.paper
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${SLOTS[slot]}: ${name}. Change`} onPress={onPress} style={({ pressed }) => ({ flex, borderRadius: 18, padding: 11, justifyContent: 'flex-end', backgroundColor: color, borderWidth: 1, borderColor: C.line, opacity: pressed ? 0.85 : 1 })}>
      <Text style={{ fontFamily: F.sans, fontSize: 11, lineHeight: 15, color: ink }}>{SLOTS[slot]}</Text>
      <Text style={{ fontFamily: F.serif, fontSize: 18, lineHeight: 20, color: ink }}>{name}</Text>
    </Pressable>
  )
}

/** Picking something here also confirms it. */
function Editor({ design, editing, onClose, onPick }: { design: Design; editing: ChoiceKey | null; onClose: () => void; onPick: (next: Finish, key: ChoiceKey) => void }) {
  const { height } = useWindowDimensions()
  const { finish, market } = design
  const label = decisions(design).find((d) => d.key === editing)?.label ?? ''
  const options = <K extends 'drawers' | 'hinges' | 'lift'>(key: K, list: { key: Finish[K]; name: string; note: string }[]) => (
    <Group>{list.map((o) => <Row key={o.key} name={o.name} note={o.note} on={finish[key] === o.key} onPress={() => onPick({ ...finish, [key]: o.key }, key)} />)}</Group>
  )
  let body: ReactNode = null
  if (editing === 'drawers') body = options('drawers', DRAWERS)
  else if (editing === 'hinges') body = options('hinges', HINGES)
  else if (editing === 'lift') body = options('lift', liftsFor(market))
  else if (editing === 'opening') body = (
    <Group>
      <Row name="Handles" note="We help you choose the handles." on={finish.opening === 'handles'} onPress={() => onPick({ ...finish, opening: 'handles' }, 'opening')} />
      <Row name="Push to open" note="Blum TIP-ON, no handles." on={finish.opening === 'push'} onPress={() => onPick({ ...finish, opening: 'push' }, 'opening')} />
    </Group>
  )
  else if (editing) body = <BoardPicker slot={editing} finish={finish} onPick={(id, family) => onPick(withBoard(finish, editing, id, family), editing)} />
  return (
    <Popup title={label} open={editing !== null} onClose={onClose}>
      <ScrollView style={{ maxHeight: height * 0.62, flexGrow: 0 }} contentContainerStyle={{ gap: 16, paddingBottom: 8 }}>{body}</ScrollView>
    </Popup>
  )
}
