import * as Linking from 'expo-linking'
import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { decor, decorLabel, decorPage, DRAWERS, HINGES, liftsFor, PRESETS, presetFinish, SLOTS, slotDecors, type Finish, type Preset, type Slot } from '../core/materials'
import type { Market } from '../core/units'
import { Body, Button, C, Caps, Choice, F, Row, Section, Title } from './kit'

interface Props {
  finish: Finish
  onChange: (next: Finish) => void
}
const SLOT_KEYS = Object.keys(SLOTS) as Slot[]
const TILE = { flexGrow: 1, flexBasis: '29%', maxWidth: '32%' } as const

/** Ready-made palettes, then every Egger board in the range for each part of the kitchen. */
export function Boards({ finish, onChange }: Props) {
  const [slot, setSlot] = useState<Slot>('lower')
  const options = slotDecors(slot)
  return (
    <>
      <View style={{ gap: 14 }}>
        <Title size={36} level={2}>Palettes</Title>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
          {PRESETS.map((p) => <Elevation key={p.key} preset={p} on={p.key === finish.preset} onPress={() => onChange(presetFinish(p.key, finish))} />)}
        </View>
      </View>
      <Section>
        <Title size={36} level={2}>Boards</Title>
        <Body tone="soft">Change any part. Every choice is an Egger board we can order.</Body>
        <Choice label="Part to change" value={slot} onChange={setSlot} options={SLOT_KEYS.map((s) => ({ value: s, label: SLOTS[s] }))} />
        <View>
          <View style={{ height: 96, backgroundColor: decor(finish[slot]).color, borderWidth: 1, borderColor: C.line }} />
          <View style={{ paddingTop: 10, gap: 2 }}>
            <Text style={{ fontFamily: F.serif, fontSize: 28, lineHeight: 30, color: C.ink }}>{decor(finish[slot]).name}</Text>
            <Body tone="soft" size={13}>Egger {decorLabel(finish[slot]).split(' ').slice(0, 2).join(' ')}</Body>
            <Button small kind="line" label="See it at Egger" hint={`Opens Egger’s page for ${decor(finish[slot]).name}`} onPress={() => Linking.openURL(decorPage(finish[slot]))} />
          </View>
        </View>
        {(['Wood', 'Colour', 'Stone and metal'] as const).map((type) => {
          const list = options.filter((o) => o.type === type)
          return list.length ? (
            <View key={type} style={{ gap: 12 }}>
              <Caps color={C.soft}>{type}</Caps>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 10, rowGap: 16 }}>
                {list.map((o) => {
                  const on = finish[slot] === o.code
                  return (
                    <Pressable key={o.code} accessibilityRole="radio" accessibilityLabel={`${o.name}, ${o.code}`} accessibilityState={{ checked: on }} aria-checked={on} onPress={() => onChange({ ...finish, [slot]: o.code, preset: on ? finish.preset : null })} style={[TILE, { gap: 7 }]}>
                      <View style={{ borderWidth: 1, borderColor: on ? C.terracotta : 'transparent', padding: 3 }}><View style={{ height: 76, backgroundColor: o.color, borderWidth: 1, borderColor: C.line }} /></View>
                      <View>
                        <Text style={{ fontFamily: on ? F.bold : F.medium, fontSize: 13, lineHeight: 17, color: C.ink }}>{o.name}</Text>
                        <Text style={{ fontFamily: F.sans, fontSize: 12, lineHeight: 18, color: C.soft }}>{o.code}</Text>
                      </View>
                    </Pressable>
                  )
                })}
              </View>
            </View>
          ) : null
        })}
        <Body tone="soft" size={13}>Screens show the average colour only, without grain. Look at a real sample before you decide.</Body>
      </Section>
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
    <Pressable accessibilityRole="radio" accessibilityLabel={`${preset.name}. ${preset.mood}`} accessibilityState={{ checked: on }} aria-checked={on} onPress={onPress} style={({ pressed }) => ({ flexGrow: 1, flexBasis: '45%', maxWidth: '48.5%', gap: 8, opacity: pressed ? 0.8 : 1 })}>
      <View style={{ borderWidth: 1, borderColor: on ? C.terracotta : 'transparent', padding: 3 }}>
        <View style={{ height: 148, borderWidth: 1, borderColor: C.line }}>
          {doors('upper', 5)}
          <View style={{ flex: 3, backgroundColor: color('splashback') }} />
          <View style={{ height: 6, backgroundColor: color('worktop'), borderTopWidth: 1, borderBottomWidth: 1, borderColor: 'rgba(24,32,26,0.28)' }} />
          {doors('lower', 6)}
        </View>
      </View>
      <Text style={{ fontFamily: F.serif, fontSize: 22, lineHeight: 23, textTransform: 'uppercase', color: C.ink }}>{preset.name}</Text>
      <Body tone="soft" size={13}>{preset.mood}</Body>
    </Pressable>
  )
}

/** Blum fittings. Only options that suit the cabinets in this market are listed. */
export function Fittings({ finish, market, onChange }: Props & { market: Market }) {
  const push = finish.opening === 'push'
  return (
    <>
      <View style={{ gap: 8 }}>
        <Title size={36} level={2}>Opening</Title>
        <Body tone="soft">Hinges, drawers and lifts are by Blum.</Body>
        <Choice label="How doors and drawers open" value={finish.opening} onChange={(opening) => onChange({ ...finish, opening })} options={[{ value: 'handles', label: 'Handles' }, { value: 'push', label: 'Push to open' }]} />
      </View>
      <View style={{ gap: 14 }}>
        <Title size={36} level={2}>Drawers</Title>
        <View>{DRAWERS.map((o) => <Row key={o.key} name={o.name} note={o.note} on={finish.drawers === o.key} onPress={() => onChange({ ...finish, drawers: o.key })} />)}</View>
      </View>
      <View style={{ gap: 14 }}>
        <Title size={36} level={2}>Door hinges</Title>
        {push ? <Body>Push-to-open doors use CLIP top hinges with Blum TIP-ON. Soft-close hinges would work against it.</Body> : <View>{HINGES.map((o) => <Row key={o.key} name={o.name} note={o.note} on={finish.hinges === o.key} onPress={() => onChange({ ...finish, hinges: o.key })} />)}</View>}
      </View>
      <View style={{ gap: 14 }}>
        <Title size={36} level={2}>Wall cabinets</Title>
        <View>{liftsFor(market).map((o) => <Row key={o.key} name={o.name} note={o.note} on={finish.lift === o.key} onPress={() => onChange({ ...finish, lift: o.key })} />)}</View>
        {finish.lift === 'doors' ? null : <Body tone="soft" size={13}>Wall cabinets narrower than {market === 'US' ? '24″' : '600 mm'} keep a hinged door.</Body>}
      </View>
    </>
  )
}
