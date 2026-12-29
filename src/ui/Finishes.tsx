import * as Linking from 'expo-linking'
import { useState } from 'react'
import { Pressable, ScrollView, Text, View } from 'react-native'
import { decor, decorLabel, decorPage, DECORS, DRAWERS, familiesFor, familyLabel, HINGES, liftsFor, pairs, PRESETS, presetFinish, search, shortList, SLOTS, slotDecors, withBoard, type Decor, type FamilyKey, type Finish, type Preset, type Slot } from '../core/materials'
import type { Market } from '../core/units'
import { Icon } from './Icon'
import { Body, C, Chip, Choice, F, Field, Group, Row, styles } from './kit'

interface Props {
  finish: Finish
  onChange: (next: Finish) => void
}
/** Egger boards by type, or under one title. `chosen` marks the one in use. */
export function Swatches({ options, chosen, onPick, title }: { options: Decor[]; chosen?: string; onPick: (d: Decor) => void; title?: string }) {
  // The same decor can come in several textures, so the texture is shown where names repeat.
  const names = options.map((o) => o.name)
  return (title ? [title] : TYPES).map((type) => {
    const list = title ? options : options.filter((o) => o.type === type)
    return list.length ? (
      <View key={type} style={{ gap: 10 }}>
        <Text style={[styles.label, { paddingLeft: 4 }]}>{type}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 10, rowGap: 14 }}>
          {list.map((o) => {
            const on = chosen === o.id
            return (
              <Pressable key={o.id} accessibilityRole={chosen === undefined ? 'button' : 'radio'} accessibilityLabel={`${o.name}, ${o.code} ${o.texture}`} accessibilityState={chosen === undefined ? undefined : { checked: on }} aria-checked={chosen === undefined ? undefined : on} onPress={() => onPick(o)} style={({ pressed }) => ({ width: '31%', gap: 6, opacity: pressed ? 0.75 : 1 })}>
                <View style={{ borderRadius: 18, borderWidth: 2, borderColor: on ? C.terracotta : 'transparent', padding: 2 }}><View style={{ height: 72, borderRadius: 14, backgroundColor: o.color, borderWidth: 1, borderColor: C.line }} /></View>
                <Text style={{ fontFamily: on ? F.bold : F.medium, fontSize: 12, lineHeight: 16, color: C.ink, paddingHorizontal: 4 }}>{o.name}{names.indexOf(o.name) !== names.lastIndexOf(o.name) ? ` ${o.texture}` : ''}</Text>
              </Pressable>
            )
          })}
        </View>
      </View>
    ) : null
  })
}

const TYPES = ['Wood', 'Colour', 'Stone and metal'] as const

/** Boards for one part of the kitchen: a short list first, then everything Egger makes for it, with a search. */
export function BoardPicker({ slot, finish, onPick }: { slot: Slot; finish: Finish; onPick: (id: string, family?: FamilyKey) => void }) {
  const chosen = finish[slot]
  const matches = pairs(finish, slot)
  const models = familiesFor(slot, chosen)
  return (
    <>
      {models.length > 1 ? <Group title={`${decor(chosen).name} comes as`}>{models.map((f) => <Row key={f} name={familyLabel(f)} on={finish.made[slot] === f} onPress={() => onPick(chosen, f)} />)}</Group> : null}
      {matches.length ? <Swatches title={slot === 'worktop' ? 'Egger pairs these with your cabinets' : slot === 'splashback' ? 'Same as your worktop' : 'Egger pairs these with your worktop'} options={matches} chosen={chosen} onPick={({ id }) => onPick(id)} /> : null}
      <Range slot={slot} chosen={chosen} onPick={({ id }) => onPick(id)} />
    </>
  )
}

/** Without a slot it shows boards for any use. */
export function Range({ slot, chosen, onPick }: { slot?: Slot; chosen?: string; onPick: (d: Decor) => void }) {
  const few = slot ? slotDecors(slot, false) : shortList()
  const [all, setAll] = useState(chosen !== undefined && !few.some((x) => x.id === chosen))
  const [type, setType] = useState<Decor['type']>(chosen ? decor(chosen).type : 'Wood')
  const [text, setText] = useState('')
  const everything = slot ? slotDecors(slot) : DECORS
  const found = text.trim() ? search(everything, text) : everything.filter((x) => x.type === type)
  return (
    <>
      <Choice label="Range" value={all ? 'all' : 'few'} onChange={(v) => setAll(v === 'all')} options={[{ value: 'few', label: 'Short list' }, { value: 'all', label: `All Egger (${everything.length})` }]} />
      {all ? (
        <>
          <Field label="Search by name or code" value={text} onChangeText={setText} autoCorrect={false} autoCapitalize="none" returnKeyType="search" placeholder="Oak, green, H3303" />
          {text.trim() ? null : <View accessibilityRole="radiogroup" accessibilityLabel="Type" style={styles.row}>{TYPES.filter((t) => everything.some((x) => x.type === t)).map((t) => <Chip key={t} label={t} on={t === type} onPress={() => setType(t)} />)}</View>}
          {found.length ? <Swatches options={found} chosen={chosen} onPick={onPick} /> : <Body tone="soft" size={14}>Nothing found. Try another word, or a code such as U604.</Body>}
        </>
      ) : <Swatches options={few} chosen={chosen} onPick={onPick} />}
      <Body tone="soft" size={13}>Screens show an average colour, without grain. Look at a real sample before you decide. We check what is available before we quote.</Body>
    </>
  )
}

/** A few boards for one part of the kitchen, shown over the 3D picture when that part is tapped. */
export function QuickBoards({ slot, finish, onChange, onMore }: Props & { slot: Slot; onMore: () => void }) {
  // Kept in one order, so the dots do not move when one is chosen.
  const [first] = useState(finish[slot])
  const usual = [...new Set([first, ...PRESETS.map((p) => p[slot])])].slice(0, 5)
  const codes = usual.includes(finish[slot]) ? usual : [...usual.slice(0, 4), finish[slot]]
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={SLOTS[slot]} style={{ backgroundColor: C.white, borderRadius: 20, paddingHorizontal: 8, paddingTop: 5 }}>
      <Text style={{ fontFamily: F.bold, fontSize: 11, lineHeight: 14, color: C.ink, textAlign: 'center' }}>{SLOTS[slot]}: {decor(finish[slot]).name}</Text>
      <View style={{ flexDirection: 'row', justifyContent: 'center' }}>
        {codes.map((code) => {
          const on = finish[slot] === code
          return (
            <Pressable key={code} accessibilityRole="radio" accessibilityLabel={decor(code).name} accessibilityState={{ checked: on }} aria-checked={on} onPress={() => onChange(withBoard(finish, slot, code))} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
              <View style={{ width: 34, height: 34, borderRadius: 17, borderWidth: 2, borderColor: on ? C.terracotta : 'transparent', padding: 2 }}><View style={{ flex: 1, borderRadius: 16, backgroundColor: decor(code).color, borderWidth: 1, borderColor: C.line }} /></View>
            </Pressable>
          )
        })}
        <Pressable accessibilityRole="button" accessibilityLabel="More boards" onPress={onMore} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name="more" /></Pressable>
      </View>
    </View>
  )
}

/** Ready-made palettes to swipe through, then every board for each part of the kitchen. */
export function Boards({ finish, onChange, slots, start = 'lower' }: Props & { slots: Slot[]; start?: Slot }) {
  const [slot, setSlot] = useState<Slot>(start)
  const now = decor(finish[slot])
  const page = decorPage(now)
  return (
    <>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16, flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}>
        {PRESETS.map((p) => <Elevation key={p.key} preset={p} on={p.key === finish.preset} onPress={() => onChange(presetFinish(p.key, finish))} />)}
      </ScrollView>
      <View accessibilityRole="radiogroup" accessibilityLabel="Part to change" style={styles.row}>{slots.map((s) => <Chip key={s} label={SLOTS[s]} on={s === slot} onPress={() => setSlot(s)} />)}</View>
      <Group><Row name={now.name} note={`${decorLabel(now.id)}. ${familyLabel(finish.made[slot])}.${page ? ' See it at Egger.' : ''}`} end={page ? 'link' : undefined} onPress={page ? () => Linking.openURL(page) : undefined} /></Group>
      <BoardPicker key={slot} slot={slot} finish={finish} onPick={(id, family) => onChange(withBoard(finish, slot, id, family))} />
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
