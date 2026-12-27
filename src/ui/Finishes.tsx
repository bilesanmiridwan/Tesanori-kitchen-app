import * as Linking from 'expo-linking'
import { useState, type ReactNode } from 'react'
import { Pressable, Text, View } from 'react-native'
import { decor, decorLabel, decorPage, DRAWERS, finishName, HINGES, liftsFor, PRESETS, presetFinish, SLOTS, slotDecors, type Finish, type Slot } from '../core/materials'
import type { Market } from '../core/units'
import { Body, Button, C, Chip, Choice, F, styles, Title } from './kit'

interface Props {
  finish: Finish
  onChange: (next: Finish) => void
}
const SLOT_KEYS = Object.keys(SLOTS) as Slot[]

/** Ready-made palettes, then every Egger board in the range for each part of the kitchen. */
export function Boards({ finish, onChange }: Props) {
  const [slot, setSlot] = useState<Slot>('lower')
  const options = slotDecors(slot)
  return (
    <View style={{ gap: 14 }}>
      <Title size={24} level={2}>Colours and boards</Title>
      <Body tone="soft">Start from a palette, then change any part. Every choice is an Egger board we can order.</Body>
      {PRESETS.map((p) => (
        <Row key={p.key} name={p.name} note={p.mood} on={p.key === finish.preset} onPress={() => onChange(presetFinish(p.key, finish))}>
          <View style={{ width: 68, height: 48, borderRadius: 8, overflow: 'hidden', flexDirection: 'row' }}>
            {(['lower', 'upper', 'worktop'] as const).map((s) => <View key={s} style={{ flex: 1, backgroundColor: decor(p[s]).color }} />)}
          </View>
        </Row>
      ))}
      <Title size={20} level={3}>Change a part</Title>
      <View accessibilityRole="radiogroup" accessibilityLabel="Part to change" style={styles.row}>{SLOT_KEYS.map((s) => <Chip key={s} label={SLOTS[s]} on={s === slot} onPress={() => setSlot(s)} />)}</View>
      <Body size={14}>{SLOTS[slot]}: {decorLabel(finish[slot])}. {finishName(finish)}.</Body>
      {(['Wood', 'Colour', 'Stone and metal'] as const).map((type) => {
        const list = options.filter((o) => o.type === type)
        return list.length ? (
          <View key={type} style={{ gap: 8 }}>
            <Text style={styles.label}>{type}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {list.map((o) => {
                const on = finish[slot] === o.code
                return (
                  <Pressable key={o.code} accessibilityRole="radio" accessibilityLabel={`${o.name}, ${o.code}`} accessibilityState={{ checked: on }} aria-checked={on} onPress={() => onChange({ ...finish, [slot]: o.code, preset: on ? finish.preset : null })}
                    style={{ flexGrow: 1, flexBasis: '29%', maxWidth: '32%', borderRadius: 12, borderWidth: 2, borderColor: on ? C.forest : 'transparent', padding: 4, gap: 6 }}>
                    <View style={{ height: 52, borderRadius: 8, borderWidth: 1, borderColor: C.line, backgroundColor: o.color }} />
                    <View style={{ paddingHorizontal: 2 }}>
                      <Text style={{ fontFamily: on ? F.bold : F.medium, fontSize: 13, lineHeight: 17, color: C.ink }}>{o.name}</Text>
                      <Text style={{ fontFamily: F.sans, fontSize: 12, lineHeight: 17, color: C.soft }}>{o.code}</Text>
                    </View>
                  </Pressable>
                )
              })}
            </View>
          </View>
        ) : null
      })}
      <Button small kind="line" style={{ alignSelf: 'flex-start' }} label={`See ${decor(finish[slot]).name} at Egger`} hint="Opens Egger’s website" onPress={() => Linking.openURL(decorPage(finish[slot]))} />
      <Body tone="soft" size={13}>Screens show the average colour only, without grain. Look at a real sample before you decide.</Body>
    </View>
  )
}

/** Blum fittings. Only options that suit the cabinets in this market are listed. */
export function Fittings({ finish, market, onChange }: Props & { market: Market }) {
  const push = finish.opening === 'push'
  return (
    <View style={{ gap: 14 }}>
      <Title size={24} level={2}>Fittings</Title>
      <Body tone="soft">Hinges, drawers and lifts by Blum.</Body>
      <Choice label="How doors and drawers open" value={finish.opening} onChange={(opening) => onChange({ ...finish, opening })} options={[{ value: 'handles', label: 'Handles' }, { value: 'push', label: 'Push to open' }]} />
      <Text style={styles.label}>Drawers</Text>
      {DRAWERS.map((o) => <Row key={o.key} name={o.name} note={o.note} on={finish.drawers === o.key} onPress={() => onChange({ ...finish, drawers: o.key })} />)}
      <Text style={styles.label}>Door hinges</Text>
      {push ? <Body size={14}>Push-to-open doors use CLIP top hinges with Blum TIP-ON. Soft-close hinges would work against it.</Body> : HINGES.map((o) => <Row key={o.key} name={o.name} note={o.note} on={finish.hinges === o.key} onPress={() => onChange({ ...finish, hinges: o.key })} />)}
      <Text style={styles.label}>Wall cabinets</Text>
      {liftsFor(market).map((o) => <Row key={o.key} name={o.name} note={o.note} on={finish.lift === o.key} onPress={() => onChange({ ...finish, lift: o.key })} />)}
      {finish.lift === 'doors' ? null : <Body tone="soft" size={13}>Wall cabinets narrower than {market === 'US' ? '24″' : '600 mm'} keep a hinged door.</Body>}
    </View>
  )
}

function Row({ name, note, on, onPress, children }: { name: string; note: string; on: boolean; onPress: () => void; children?: ReactNode }) {
  return (
    <Pressable accessibilityRole="radio" accessibilityLabel={`${name}. ${note}`} accessibilityState={{ checked: on }} aria-checked={on} onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: on ? 11 : 12, borderRadius: 14, borderWidth: on ? 2 : 1, borderColor: on ? C.forest : C.line, backgroundColor: C.card }}>
      {children}
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: F.serif, fontSize: 20, textTransform: children ? 'uppercase' : 'none', color: C.ink }}>{name}</Text>
        <Body tone="soft" size={13}>{note}</Body>
      </View>
    </Pressable>
  )
}
