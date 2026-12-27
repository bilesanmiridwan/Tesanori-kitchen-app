import { router, useLocalSearchParams } from 'expo-router'
import { useCallback, useState } from 'react'
import { View } from 'react-native'
import { carryItems, suggest, type Design } from '../../core/layout'
import { addOpening, areas, setWallLength, updateOpening, wallName, walls, type OpeningKind, type Room } from '../../core/room'
import { formatArea, formatLength } from '../../core/units'
import { useStore } from '../../state/store'
import { PlanCanvas } from '../../ui/Canvas'
import { Body, C, Choice, Group, IconButton, LengthField, Row, styles, Title } from '../../ui/kit'
import { Missing, Workspace } from '../../ui/Screen'

const SIZES: Record<OpeningKind, { width: number; height: number; sill: number }> = {
  door: { width: 900, height: 2100, sill: 0 },
  window: { width: 1200, height: 1100, sill: 1050 },
  opening: { width: 1200, height: 2100, sill: 0 },
}
const NAMES: Record<OpeningKind, string> = { door: 'Door', window: 'Window', opening: 'Open doorway' }

export default function RoomScreen() {
  const { id, notes } = useLocalSearchParams<{ id: string; notes?: string }>()
  const { designs, update } = useStore()
  const design = designs.find((d) => d.id === id)
  const [picked, setPicked] = useState<number | null>(0)
  const [tab, setTab] = useState<'walls' | 'openings'>('walls')
  const [message, setMessage] = useState<string | undefined>(notes)
  const [past, setPast] = useState<Pick<Design, 'room' | 'items'>[]>([])
  const clear = useCallback(() => setMessage(undefined), [])
  if (!design) return <Missing />
  const { room, market } = design
  const sides = walls(room)
  const size = areas(room)
  const wall = sides.find((w) => w.index === picked && !w.open) ?? sides.find((w) => !w.open)!

  /** Cabinets that no longer fit a changed room are kept, and flagged on the design screen. */
  const save = (next: Room | null, failure: string) => {
    if (!next) return failure
    setMessage(undefined)
    setPast([...past.slice(-29), { room, items: design.items }])
    // A ready-made room becomes the customer's own once they change it. The sample scan stays a sample.
    if (next.source === 'sample' && !next.existing.length) next = { ...next, source: 'measured' }
    update(design.id, { room: next, items: carryItems(design.items, room, next) })
    return null
  }
  const undo = () => {
    const last = past[past.length - 1]
    if (!last) return
    setPast(past.slice(0, -1))
    setMessage(undefined)
    update(design.id, last)
  }
  const add = (kind: OpeningKind) => setMessage(save(addOpening(room, wall.index, kind, SIZES[kind]), `There is no space for that on ${wallName(wall.index)}.`) ?? undefined)
  const next = () => {
    if (!design.items.length) update(design.id, { items: suggest(room, market) })
    router.push({ pathname: '/design/[id]', params: { id: design.id } })
  }

  return (
    <Workspace
      title="Room"
      onBack={() => router.dismissTo('/')}
      next={{ label: 'Design', onPress: next }}
      canvas={<PlanCanvas existing scene={{ room, items: design.items, market, finish: design.finish, selectedWall: wall.index }} onSelectWall={(i) => i !== null && setPicked(i)} onResize={(next) => save(next, '')} />}
      floating={
        <>
          <View style={{ backgroundColor: 'rgba(20,31,20,0.42)', borderRadius: 22, minHeight: 44, paddingHorizontal: 16, justifyContent: 'center' }}><Body tone="light" size={13}>Floor {formatArea(size.floor, market)}, walls {formatArea(size.wall, market)}</Body></View>
          <IconButton light icon="undo" label="Undo" disabled={!past.length} onPress={undo} />
        </>
      }
      message={message}
      onMessageDone={clear}
      tools={[{ key: 'walls', label: 'Walls', icon: 'walls' }, { key: 'openings', label: 'Doors and windows', icon: 'door' }]}
      tool={tab}
      onTool={setTab}
      panel={tab}
    >
      {tab === 'walls' ? (
        <>
          <Body tone="soft" size={14}>
            {room.source === 'scan' ? 'Scans can be a little out. Check the longest walls with a tape measure.' : room.source === 'sample' && !room.existing.length ? 'Change these to your own wall lengths. The cabinets come with you.' : room.source === 'sample' ? 'A made-up room, to show what a scan gives you. Dashed shapes are the old kitchen.' : 'Drag a wall on the plan, or type its exact length.'}
          </Body>
          <View style={styles.fields}>
            {sides.filter((w) => !w.open).map((w) => (
              <LengthField key={w.index} label={wallName(w.index)} value={Math.round(w.length)} market={market} style={{ flexGrow: 1, flexBasis: 130 }}
                onChange={(mm) => (mm > 20000 ? `Use ${formatLength(20000, market)} or less.` : save(setWallLength(room, w.index, mm), 'That length does not work with the other walls or openings.'))} />
            ))}
            <LengthField label="Ceiling height" value={room.height} market={market} style={{ flexGrow: 1, flexBasis: 130 }}
              onChange={(mm) => (mm < 2200 || mm > 5000 || room.openings.some((o) => o.sill + o.height > mm) ? `Use ${formatLength(2200, market)} to ${formatLength(5000, market)}, above every opening.` : save({ ...room, height: mm }, ''))} />
          </View>
        </>
      ) : (
        <>
          <Choice label="Wall" value={String(wall.index)} onChange={(v) => setPicked(Number(v))} options={sides.filter((w) => !w.open).map((w) => ({ value: String(w.index), label: sides.length > 6 ? wallName(w.index).slice(5) : wallName(w.index) }))} />
          <Group>{(['door', 'window', 'opening'] as const).map((k) => <Row key={k} icon="plus" name={`Add ${NAMES[k].toLowerCase()}`} value={wallName(wall.index)} end="next" onPress={() => add(k)} />)}</Group>
          {room.openings.map((o) => (
            <View key={o.id} style={{ backgroundColor: C.stone, borderRadius: 18, padding: 14, gap: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Title size={22} level={2}>{NAMES[o.kind]}, {wallName(o.wall)}</Title>
                <IconButton icon="trash" label={`Remove the ${NAMES[o.kind].toLowerCase()} on ${wallName(o.wall)}`} onPress={() => save({ ...room, openings: room.openings.filter((x) => x.id !== o.id) }, '')} />
              </View>
              <View style={styles.fields}>
                <LengthField label="Width" value={o.width} market={market} style={{ flex: 1, minWidth: 120 }} onChange={(width) => save(updateOpening(room, o.id, { width }), 'It does not fit on the wall at that width.')} />
                <LengthField label="From the wall’s start" value={o.offset} market={market} style={{ flex: 1, minWidth: 120 }} onChange={(offset) => save(updateOpening(room, o.id, { offset }), 'It does not fit there.')} />
              </View>
            </View>
          ))}
          {room.openings.length ? <Body tone="soft" size={13}>A wall starts at the end you reach first going clockwise around the plan.</Body> : null}
        </>
      )}
    </Workspace>
  )
}
