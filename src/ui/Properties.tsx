import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { find, remove, resize } from '../core/edit'
import { HANDLE_KEYS, handleDrawing } from '../core/drawing'
import { carryItems } from '../core/layout'
import { HANDLES, MAX_THICKNESS, MIN_THICKNESS, OPENING_NAMES, setThickness, setWallLength, wallName, type HandleKey, type Room } from '../core/room'
import { formatLength } from '../core/units'
import type { Editor } from '../state/editor'
import { DrawingView } from './DrawingView'
import { Body, C, F, Group, IconButton, LengthField, Row, styles, Title } from './kit'
import { Popup } from './Screen'

/** What a selected door, window, opening or wall is made of and how big it is. Where it stands is set on the drawing. */
export function Properties({ editor }: { editor: Editor }) {
  const { saved, market, selected, select, commit } = editor
  const [choosing, setChoosing] = useState(false)
  const { room, items } = saved
  const it = find(saved, selected)
  if (!it || it.type === 'item') return null
  const len = (mm: number) => formatLength(mm, market)
  const save = (next: Room | null, failure: string) => {
    if (!next) return failure
    commit({ room: next, items })
    return null
  }
  const head = (title: string, note: string, canRemove: boolean) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <View style={{ flex: 1 }}>
        <Title level={2}>{title}</Title>
        <Body tone="soft" size={13}>{note}</Body>
      </View>
      {canRemove ? <IconButton icon="trash" label="Remove" onPress={() => { commit(remove(saved, selected!)); select(null) }} /> : null}
      <IconButton icon="close" label="Done" onPress={() => select(null)} />
    </View>
  )
  const field = { flexGrow: 1, flexBasis: 130 }
  if (it.type === 'opening') {
    const o = it.opening
    const unfit = 'That does not fit on the wall. Try a smaller size, or move it first.'
    return (
      <>
        {head(OPENING_NAMES[o.kind], `${wallName(o.wall, room)}. Drag it on the drawing to move it.`, true)}
        <View style={styles.fields}>
          <LengthField key={`${o.id}w`} label="Width" value={o.width} market={market} style={field} onChange={(width) => save(resize(room, o.id, { width }), unfit)} />
          <LengthField key={`${o.id}h`} label="Height" value={o.height} market={market} style={field} onChange={(height) => save(resize(room, o.id, { height }), `Use ${len(300)} to ${len(room.height - o.sill)}.`)} />
          {o.kind === 'window' ? <LengthField key={`${o.id}s`} label="Height above the floor" allowZero value={o.sill} market={market} style={field} onChange={(sill) => save(resize(room, o.id, { sill }), `Use ${len(room.height - o.height)} or less.`)} /> : null}
        </View>
        {o.kind === 'door' ? (
          <>
            <Group><Row icon="door" name="Handle and knob" value={HANDLES[o.handle ?? 'lever']} onPress={() => setChoosing(true)} /></Group>
            <Popup title="Handle and knob" open={choosing} onClose={() => setChoosing(false)}>
              <HandlePicker value={o.handle ?? 'lever'} onChange={(handle) => { save(resize(room, o.id, { handle }), unfit); setChoosing(false) }} />
            </Popup>
          </>
        ) : null}
      </>
    )
  }
  const { wall } = it
  return (
    <>
      {head(wallName(wall.index, room), it.type === 'partition' ? 'Inside the room. Drag it on the drawing to move it.' : 'Part of the room’s outline.', it.type === 'partition')}
      <View style={styles.fields}>
        <LengthField key={`${selected}t`} label="Wall thickness" value={wall.thickness} market={market} style={field} onChange={(mm) => save(setThickness(room, wall.index, mm), mm < MIN_THICKNESS || mm > MAX_THICKNESS ? `Use ${len(MIN_THICKNESS)} to ${len(MAX_THICKNESS)}.` : 'The wall does not fit at that thickness.')} />
        {it.type === 'side' ? (
          <LengthField key={`${selected}l`} label="Wall length" value={Math.round(wall.length)} market={market} style={field} onChange={(mm) => {
            const next = mm > 20000 ? null : setWallLength(room, wall.index, mm)
            if (!next) return mm > 20000 ? `Use ${len(20000)} or less.` : 'That length does not work with the other walls or openings.'
            commit({ room: next, items: carryItems(items, room, next) })
            return null
          }} />
        ) : null}
      </View>
    </>
  )
}

/** Pictures of each handle on a door. */
function HandlePicker({ value, onChange }: { value: HandleKey; onChange: (handle: HandleKey) => void }) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="Handle and knob" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      {HANDLE_KEYS.map((key) => {
        const on = key === value
        return (
          <Pressable key={key} accessibilityRole="radio" accessibilityLabel={HANDLES[key]} accessibilityState={{ checked: on }} aria-checked={on} onPress={() => onChange(key)} style={({ pressed }) => ({ flexGrow: 1, flexBasis: '22%', minWidth: 76, gap: 6, opacity: pressed ? 0.8 : 1 })}>
            <View style={{ borderWidth: 2, borderColor: on ? C.terracotta : 'transparent', borderRadius: 18, padding: 2 }}>
              <View style={{ height: 112, borderRadius: 14, overflow: 'hidden', backgroundColor: C.white, borderWidth: 1, borderColor: C.line }}><DrawingView drawing={handleDrawing(key)} label="" /></View>
            </View>
            <Text style={{ fontFamily: on ? F.bold : F.medium, fontSize: 13, lineHeight: 17, color: C.ink, textAlign: 'center' }}>{HANDLES[key]}</Text>
          </Pressable>
        )
      })}
    </View>
  )
}
