import { useState } from 'react'
import { Pressable, ScrollView, Text, View } from 'react-native'
import { decor, DECORS, familiesFor, LOOK_PALETTES, PRESETS, search, shortList, slotDecors, STONES, type Decor, type Preset, type Slot } from '../core/materials'
import { Body, C, Chip, Choice, F, Field, styles } from './kit'

/** Materials by type, or under one title. `chosen` marks the one in use, `note` adds a line under each. */
export function Swatches({ options, chosen, onPick, title, note }: { options: Decor[]; chosen?: string; onPick: (d: Decor) => void; title?: string; note?: (d: Decor) => string }) {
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
              <Pressable key={o.id} accessibilityRole={chosen === undefined ? 'button' : 'radio'} accessibilityLabel={[o.name, [o.code || o.brand, o.texture].filter(Boolean).join(' '), note?.(o)].filter(Boolean).join(', ')} accessibilityState={chosen === undefined ? undefined : { checked: on }} aria-checked={chosen === undefined ? undefined : on} onPress={() => onPick(o)} style={({ pressed }) => ({ width: '31%', gap: 6, opacity: pressed ? 0.75 : 1 })}>
                <View style={{ borderRadius: 18, borderWidth: 2, borderColor: on ? C.terracotta : 'transparent', padding: 2 }}><View style={{ height: 72, borderRadius: 14, backgroundColor: o.color, borderWidth: 1, borderColor: C.line }} /></View>
                <Text style={{ fontFamily: on ? F.bold : F.medium, fontSize: 12, lineHeight: 16, color: C.ink, paddingHorizontal: 4 }}>{o.name}{names.indexOf(o.name) !== names.lastIndexOf(o.name) ? ` ${o.texture}` : ''}</Text>
                <Text style={{ fontFamily: F.sans, fontSize: 11, lineHeight: 14, marginTop: -5, color: C.soft, paddingHorizontal: 4 }}>{o.code ? `${o.code} ${o.texture}` : o.brand}{note ? `\n${note(o)}` : ''}</Text>
              </Pressable>
            )
          })}
        </View>
      </View>
    ) : null
  })
}

const TYPES = ['Wood', 'Colour', 'Stone and metal'] as const

/** Without a slot it shows boards for any use. */
export function Range({ slot, chosen, onPick, note }: { slot?: Slot; chosen?: string; onPick: (d: Decor) => void; note?: (d: Decor) => string }) {
  const few = slot ? slotDecors(slot, false) : shortList()
  const [all, setAll] = useState(chosen !== undefined && !few.some((x) => x.id === chosen))
  const [type, setType] = useState<Decor['type']>(chosen ? decor(chosen).type : 'Wood')
  const [text, setText] = useState('')
  const [maker, setMaker] = useState('Every maker')
  const everything = slot ? slotDecors(slot) : [...DECORS, ...STONES]
  const makers = ['Every maker', ...new Set(everything.map((x) => x.brand))]
  const from = everything.filter((x) => maker === makers[0] || x.brand === maker)
  const found = text.trim() ? search(from, text) : from.filter((x) => x.type === type)
  // Something the catalogue has, but not made for this surface.
  const elsewhere = slot && text.trim() ? search([...DECORS, ...STONES], text).filter((x) => !familiesFor(slot, x.id).length) : []
  return (
    <>
      <Choice label="Range" value={all ? 'all' : 'few'} onChange={(v) => setAll(v === 'all')} options={[{ value: 'few', label: 'Short list' }, { value: 'all', label: `Whole catalogue (${everything.length})` }]} />
      {all ? (
        <>
          <Field label="Search by name, maker or code" value={text} onChangeText={setText} autoCorrect={false} autoCapitalize="none" returnKeyType="search" placeholder="Oak, green, H3303" />
          {makers.length > 2 ? <View accessibilityRole="radiogroup" accessibilityLabel="Maker" style={styles.row}>{makers.map((m) => <Chip key={m} label={m} on={m === maker} onPress={() => { setMaker(m); if (!everything.some((x) => x.type === type && (m === makers[0] || x.brand === m))) setType('Stone and metal') }} />)}</View> : null}
          {text.trim() ? null : <View accessibilityRole="radiogroup" accessibilityLabel="Type" style={styles.row}>{TYPES.filter((t) => from.some((x) => x.type === t)).map((t) => <Chip key={t} label={t} on={t === type} onPress={() => setType(t)} />)}</View>}
          {found.length ? <Swatches options={found} chosen={chosen} onPick={onPick} note={note} /> : <Body tone="soft" size={14}>Nothing found. Try another word, or a code such as U604.</Body>}
          {elsewhere.length ? <Body tone="soft" size={13}>{`Not made for this surface, so not listed: ${elsewhere.slice(0, 4).map((x) => `${x.name} ${x.code} ${x.texture}`.trim()).join(', ')}${elsewhere.length > 4 ? ` and ${elsewhere.length - 4} more` : ''}.`}</Body> : null}
        </>
      ) : <Swatches options={few} chosen={chosen} onPick={onPick} note={note} />}
      <Body tone="soft" size={13}>Screens show an average colour, without grain. Look at a real sample before you decide. We check what is available before we quote.</Body>
    </>
  )
}

/** Ready-made palettes to swipe through. */
export function Palettes({ chosen, onPick }: { chosen: string | null; onPick: (key: string) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="radiogroup" accessibilityLabel="Kitchen look" style={{ marginHorizontal: -16, flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}>
      {[...LOOK_PALETTES, ...PRESETS].map((p) => <Elevation key={p.key} preset={p} on={p.key === chosen} onPress={() => onPick(p.key)} />)}
    </ScrollView>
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

