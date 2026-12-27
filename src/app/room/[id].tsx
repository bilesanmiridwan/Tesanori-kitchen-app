import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'
import { carryItems, suggest, type Design } from '../../core/layout'
import { addOpening, areas, setWallLength, updateOpening, wallName, walls, type OpeningKind, type Room } from '../../core/room'
import { formatArea, formatLength } from '../../core/units'
import { useStore } from '../../state/store'
import { PlanCanvas } from '../../ui/Canvas'
import { Body, Button, Card, Choice, Fact, LengthField, styles, Title } from '../../ui/kit'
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
  const [message, setMessage] = useState<string>()
  const [past, setPast] = useState<Pick<Design, 'room' | 'items'>[]>([])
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
      step="Room"
      canvas={<PlanCanvas existing scene={{ room, items: design.items, market, palette: design.palette, selectedWall: wall.index }} onSelectWall={(i) => i !== null && setPicked(i)} onResize={(next) => save(next, '')} />}
      footer={
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button kind="line" label="Undo" disabled={!past.length} onPress={undo} />
          <Button style={{ flex: 1 }} label={design.items.length ? 'Back to the design' : 'Design this kitchen'} onPress={next} />
        </View>
      }
    >
      <View style={{ gap: 10 }}>
        <Title size={30}>{room.source === 'measured' ? 'Set the walls' : 'Check the walls'}</Title>
        <Body tone="soft">
          {room.source === 'scan' ? 'Scans can be a little out. Check the longest walls with a tape measure and correct any that differ.' : room.source === 'sample' ? 'This is a made-up room, to show what a scan gives you. Dashed shapes are the old kitchen.' : 'Changing one wall moves the walls joined to it, so the room stays square.'}
        </Body>
        <Body tone="soft">Drag a wall on the plan to move it, or type its exact length here.</Body>
        {notes ? <Body tone="clay">{notes}</Body> : null}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
        {sides.filter((w) => !w.open).map((w) => (
          <LengthField key={w.index} label={wallName(w.index)} value={Math.round(w.length)} market={market} style={{ flexGrow: 1, flexBasis: 140 }}
            onChange={(mm) => (mm > 20000 ? `Use ${formatLength(20000, market)} or less.` : save(setWallLength(room, w.index, mm), 'That length does not work with the other walls or openings.'))} />
        ))}
        <LengthField label="Ceiling height" value={room.height} market={market} style={{ flexGrow: 1, flexBasis: 140 }}
          onChange={(mm) => (mm < 2200 || mm > 5000 || room.openings.some((o) => o.sill + o.height > mm) ? `Use ${formatLength(2200, market)} to ${formatLength(5000, market)}, above every opening.` : save({ ...room, height: mm }, ''))} />
      </View>

      <View style={{ flexDirection: 'row', gap: 24 }}>
        <Fact label="Floor area" value={formatArea(size.floor, market)} />
        <Fact label="Wall area" value={formatArea(size.wall, market)} />
      </View>

      <View style={{ gap: 14 }}>
        <Title size={24} level={2}>Doors and windows</Title>
        <Body tone="soft">Choose a wall here or tap it on the plan, then add what is on it.</Body>
        <View style={styles.row}><Choice label="Wall" value={String(wall.index)} onChange={(v) => setPicked(Number(v))} options={sides.filter((w) => !w.open).map((w) => ({ value: String(w.index), label: wallName(w.index).slice(5) }))} /></View>
        <View style={styles.row}>{(['door', 'window', 'opening'] as const).map((k) => <Button key={k} small kind="line" label={`Add ${NAMES[k].toLowerCase()}`} onPress={() => add(k)} />)}</View>
        {message ? <Body tone="clay">{message}</Body> : null}
        {room.openings.map((o) => (
          <Card key={o.id}>
            <View style={[styles.row, { justifyContent: 'space-between' }]}>
              <Title size={20} level={3}>{NAMES[o.kind]}, {wallName(o.wall)}</Title>
              <Button small kind="line" label="Remove" hint={`Removes the ${NAMES[o.kind].toLowerCase()} on ${wallName(o.wall)}`} onPress={() => save({ ...room, openings: room.openings.filter((x) => x.id !== o.id) }, '')} />
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
              <LengthField label="Width" value={o.width} market={market} style={{ flex: 1, minWidth: 120 }} onChange={(width) => save(updateOpening(room, o.id, { width }), 'It does not fit on the wall at that width.')} />
              <LengthField label="From the wall’s start" value={o.offset} market={market} style={{ flex: 1, minWidth: 120 }} onChange={(offset) => save(updateOpening(room, o.id, { offset }), 'It does not fit there.')} />
            </View>
          </Card>
        ))}
        {room.openings.length ? <Body tone="soft" size={13}>A wall starts at the end you reach first going clockwise around the plan.</Body> : null}
      </View>
    </Workspace>
  )
}
