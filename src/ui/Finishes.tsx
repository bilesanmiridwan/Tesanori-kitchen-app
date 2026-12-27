import * as Linking from 'expo-linking'
import { useState } from 'react'
import { Pressable, ScrollView, Text, View } from 'react-native'
import { decor, decorPage, DRAWERS, HINGES, liftsFor, PRESETS, presetFinish, SLOTS, slotDecors, type Decor, type Finish, type Preset, type Slot } from '../core/materials'
import type { Market } from '../core/units'
import { Body, C, Choice, F, Group, Row, styles } from './kit'

interface Props {
  finish: Finish
  onChange: (next: Finish) => void
}
const SHORT: Record<Slot, string> = { lower: 'Lower', upper: 'Upper', worktop: 'Worktop', splashback: 'Splash' }

/** Egger boards by type. `chosen` marks the one in use. */
export function Swatches({ options, chosen, onPick }: { options: Decor[]; chosen?: string; onPick: (d: Decor) => void }) {
  return (['Wood', 'Colour', 'Stone and metal'] as const).map((type) => {
    const list = options.filter((o) => o.type === type)
    return list.length ? (
      <View key={type} style={{ gap: 10 }}>
        <Text style={[styles.label, { paddingLeft: 4 }]}>{type}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 10, rowGap: 14 }}>
          {list.map((o) => {
            const on = chosen === o.code
            return (
              <Pressable key={o.code} accessibilityRole={chosen === undefined ? 'button' : 'radio'} accessibilityLabel={`${o.name}, ${o.code}`} accessibilityState={chosen === undefined ? undefined : { checked: on }} aria-checked={chosen === undefined ? undefined : on} onPress={() => onPick(o)} style={({ pressed }) => ({ width: '31%', gap: 6, opacity: pressed ? 0.75 : 1 })}>
                <View style={{ borderRadius: 18, borderWidth: 2, borderColor: on ? C.terracotta : 'transparent', padding: 2 }}><View style={{ height: 72, borderRadius: 14, backgroundColor: o.color, borderWidth: 1, borderColor: C.line }} /></View>
                <Text style={{ fontFamily: on ? F.bold : F.medium, fontSize: 12, lineHeight: 16, color: C.ink, paddingHorizontal: 4 }}>{o.name}</Text>
              </Pressable>
            )
          })}
        </View>
      </View>
    ) : null
  })
}

/** Ready-made palettes to swipe through, then every board for each part of the kitchen. */
export function Boards({ finish, onChange }: Props) {
  const [slot, setSlot] = useState<Slot>('lower')
  const now = decor(finish[slot])
  return (
    <>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16, flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}>
        {PRESETS.map((p) => <Elevation key={p.key} preset={p} on={p.key === finish.preset} onPress={() => onChange(presetFinish(p.key, finish))} />)}
      </ScrollView>
      <Choice label="Part to change" value={slot} onChange={setSlot} options={(Object.keys(SLOTS) as Slot[]).map((s) => ({ value: s, label: SHORT[s] }))} />
      <Group><Row name={now.name} note={`${SLOTS[slot]}, Egger ${now.code} ST${now.texture}. See it at Egger.`} end="link" onPress={() => Linking.openURL(decorPage(now.code))} /></Group>
      <Swatches options={slotDecors(slot)} chosen={finish[slot]} onPick={({ code }) => onChange({ ...finish, [slot]: code, preset: finish[slot] === code ? finish.preset : null })} />
      <Body tone="soft" size={13}>Screens show the average colour only, without grain. Look at a real sample before you decide.</Body>
    </>
  )
}

/** A palette drawn as a small kitchen wall: wall cabinets, splashback, worktop, lower cabinets. */
function Elevation({ preset, on, onPress }: { preset: Preset; on: boolean; onPress: () => void }) {
  const color = (slot: Slot) => decor(preset[slot]).color
  const doors = (slot: Slot, flex: number) => (
    <View style={{ flex, flexDirection: 'row', backgroundColor: color(slot) }}>{[0, 1, 2].map((i) => <View key={i} style={{ flex: 1, borderLeftWidth: i ? 1 : 0, borderColor: 'rgba(24,32,26,0.28)' }} />)}</View>
  )
  return (
    <Pressable accessibilityRole="radio" accessibilityLabel={`${preset.name}. ${preset.mood}`} accessibilityState={{ checked: on }} aria-checked={on} onPress={onPress} style={({ pressed }) => ({ width: 116, gap: 6, opacity: pressed ? 0.8 : 1 })}>
      <View style={{ borderWidth: 2, borderColor: on ? C.terracotta : 'transparent', borderRadius: 18, padding: 2 }}>
        <View style={{ height: 104, borderRadius: 14, overflow: 'hidden', borderWidth: 1, borderColor: C.line }}>
          {doors('upper', 5)}
          <View style={{ flex: 3, backgroundColor: color('splashback') }} />
          <View style={{ height: 5, backgroundColor: color('worktop'), borderTopWidth: 1, borderBottomWidth: 1, borderColor: 'rgba(24,32,26,0.28)' }} />
          {doors('lower', 6)}
        </View>
      </View>
      <Text style={{ fontFamily: on ? F.bold : F.medium, fontSize: 12, lineHeight: 16, color: C.ink, paddingHorizontal: 4 }}>{preset.name}</Text>
    </Pressable>
  )
}

/** Blum fittings. Only options that suit the cabinets in this market are listed. */
export function Fittings({ finish, market, onChange }: Props & { market: Market }) {
  const push = finish.opening === 'push'
  return (
    <>
      <Choice label="How doors and drawers open" value={finish.opening} onChange={(opening) => onChange({ ...finish, opening })} options={[{ value: 'handles', label: 'Handles' }, { value: 'push', label: 'Push to open' }]} />
      <Group title="Blum drawers">{DRAWERS.map((o) => <Row key={o.key} name={o.name} note={o.note} on={finish.drawers === o.key} onPress={() => onChange({ ...finish, drawers: o.key })} />)}</Group>
      {push ? <Body tone="soft" size={14}>Push-to-open doors use Blum CLIP top hinges with TIP-ON. Soft-close hinges would work against it.</Body> : <Group title="Blum door hinges">{HINGES.map((o) => <Row key={o.key} name={o.name} note={o.note} on={finish.hinges === o.key} onPress={() => onChange({ ...finish, hinges: o.key })} />)}</Group>}
      <Group title="Wall cabinets">{liftsFor(market).map((o) => <Row key={o.key} name={o.name} note={o.note} on={finish.lift === o.key} onPress={() => onChange({ ...finish, lift: o.key })} />)}</Group>
      {finish.lift === 'doors' ? null : <Body tone="soft" size={13}>Wall cabinets narrower than {market === 'US' ? '24″' : '600 mm'} keep a hinged door.</Body>}
    </>
  )
}
