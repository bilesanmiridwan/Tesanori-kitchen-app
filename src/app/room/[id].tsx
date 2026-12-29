import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'
import { find } from '../../core/edit'
import { carryItems, suggest, type Design } from '../../core/layout'
import { areas, OPENING_NAMES, outline, setWallLength, wallName, type OpeningKind, type Room } from '../../core/room'
import { formatArea, formatLength } from '../../core/units'
import { useStore } from '../../state/store'
import { useEditor } from '../../state/editor'
import { Properties } from '../../ui/Properties'
import { Viewport } from '../../ui/Viewport'
import { Body, Group, IconButton, LengthField, Row, styles } from '../../ui/kit'
import { Missing, Workspace } from '../../ui/Screen'

export default function RoomScreen() {
  const { id, notes } = useLocalSearchParams<{ id: string; notes?: string }>()
  const design = useStore().designs.find((d) => d.id === id)
  return design ? <Editor key={design.id} design={design} notes={notes} /> : <Missing />
}

function Editor({ design, notes }: { design: Design; notes?: string }) {
  const { update } = useStore()
  const editor = useEditor(design, { ownRoom: true })
  const [tab, setTab] = useState<'walls' | 'openings'>('walls')
  const [note, setNote] = useState(notes)
  const { room, market } = design
  const sides = outline(room)
  const size = areas(room)
  const picked = find(editor.saved, editor.selected)

  /** Cabinets that no longer fit a changed room are kept, and flagged on the design screen. */
  const save = (next: Room | null, failure: string) => {
    if (!next) return failure
    editor.commit({ room: next, items: carryItems(design.items, room, next) })
    return null
  }
  const add = (kind: OpeningKind) => {
    const near = picked && 'wall' in picked ? picked.wall.index : undefined
    if (!editor.place(kind, near)) editor.setMessage(`There is no space left for a ${OPENING_NAMES[kind].toLowerCase()}.`)
  }
  const next = () => {
    if (!design.items.length) update(design.id, { items: suggest(room, market) })
    router.push({ pathname: '/design/[id]', params: { id: design.id } })
  }

  return (
    <Workspace
      title="Room"
      onBack={() => router.dismissTo('/')}
      next={{ label: 'Design', onPress: next }}
      canvas={<Viewport editor={editor} finish={design.finish} mode="plan" existing onResize={(next) => save(next, '')} />}
      away={editor.draft !== null}
      floating={
        <>
          <View style={{ backgroundColor: 'rgba(20,31,20,0.42)', borderRadius: 22, minHeight: 44, paddingHorizontal: 16, justifyContent: 'center' }}><Body tone="light" size={13}>Floor {formatArea(size.floor, market)}, walls {formatArea(size.wall, market)}</Body></View>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <IconButton light icon="undo" label="Undo" disabled={!editor.canUndo} onPress={editor.undo} />
            <IconButton light icon="redo" label="Redo" disabled={!editor.canRedo} onPress={editor.redo} />
          </View>
        </>
      }
      message={editor.message ?? note}
      onMessageDone={() => { setNote(undefined); editor.clear() }}
      tools={[{ key: 'walls', label: 'Walls', icon: 'walls' }, { key: 'openings', label: 'Doors and windows', icon: 'door' }]}
      tool={picked ? undefined : tab}
      onTool={(next) => { editor.select(null); setTab(next) }}
      panel={picked ? editor.selected! : tab}
    >
      {picked ? <Properties key={editor.selected} editor={editor} /> : tab === 'walls' ? (
        <>
          <Body tone="soft" size={14}>
            {room.source === 'scan' ? 'Scans can be a little out. Check the longest walls with a tape measure.' : room.source === 'sample' && !room.existing.length ? 'Change these to your own wall lengths. The cabinets come with you.' : room.source === 'sample' ? 'A made-up room, to show what a scan gives you. Dashed shapes are the old kitchen.' : 'Drag a wall on the plan, or type its exact length.'}
          </Body>
          <View style={styles.fields}>
            {sides.filter((w) => !w.open).map((w) => (
              <LengthField key={w.index} label={wallName(w.index, room)} value={Math.round(w.length)} market={market} style={{ flexGrow: 1, flexBasis: 130 }}
                onChange={(mm) => (mm > 20000 ? `Use ${formatLength(20000, market)} or less.` : save(setWallLength(room, w.index, mm), 'That length does not work with the other walls or openings.'))} />
            ))}
            <LengthField label="Ceiling height" value={room.height} market={market} style={{ flexGrow: 1, flexBasis: 130 }}
              onChange={(mm) => (mm < 2200 || mm > 5000 || room.openings.some((o) => o.sill + o.height > mm) ? `Use ${formatLength(2200, market)} to ${formatLength(5000, market)}, above every opening.` : save({ ...room, height: mm }, ''))} />
          </View>
          <Group><Row icon="walls" name="Add wall" note="Draw a wall inside the room." end="plus" onPress={editor.drawWall} /></Group>
        </>
      ) : (
        <>
          <Body tone="soft" size={14}>Pick one to add, then drag it along the walls on the plan. Tap one on the plan to change it.</Body>
          <Group>{(['door', 'window', 'opening'] as const).map((k) => <Row key={k} icon={k} name={`Add ${OPENING_NAMES[k].toLowerCase()}`} end="plus" onPress={() => add(k)} />)}</Group>
          {room.openings.length ? <Group title="In this room">{room.openings.map((o) => <Row key={o.id} icon={o.kind} name={OPENING_NAMES[o.kind]} note={wallName(o.wall, room)} value={formatLength(o.width, market)} onPress={() => editor.select(o.id)} />)}</Group> : null}
        </>
      )}
    </Workspace>
  )
}
