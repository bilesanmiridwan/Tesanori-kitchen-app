import { router, useLocalSearchParams } from 'expo-router'
import { useMemo, useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { catalogue, type ItemKind } from '../../core/catalog'
import { bestTurn, itemDrawing, type Scene } from '../../core/drawing'
import { addItem, checks, duplicateItem, gaps, problem, setGap, suggest, type Design, type Item, type Side } from '../../core/layout'
import type { Finish } from '../../core/materials'
import { wallName } from '../../core/room'
import { formatLength, formatWidth } from '../../core/units'
import { canTapeOut, showInRoom } from '../../scanner'
import { useHistory, useStore } from '../../state/store'
import { Sheet } from '../../ui/Brand'
import { PlanCanvas, SpaceCanvas } from '../../ui/Canvas'
import { DrawingView } from '../../ui/DrawingView'
import { Body, Button, C, Chip, Choice, F, LengthField, Notice, Section, styles, Title } from '../../ui/kit'
import { Boards, Fittings } from '../../ui/Finishes'
import { Missing, Workspace } from '../../ui/Screen'

type Tab = 'cabinets' | 'colours' | 'fittings' | 'check'
const KINDS: ItemKind[] = ['base', 'drawers', 'sink', 'hob', 'dishwasher', 'wall', 'hood', 'larder', 'fridge', 'island']

const SIDES: Record<Side, string> = { left: 'Space to the left', right: 'Space to the right', front: 'Space in front', back: 'Space behind' }

export default function DesignScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const design = useStore().designs.find((d) => d.id === id)
  return design ? <Editor design={design} /> : <Missing />
}

function Editor({ design }: { design: Design }) {
  const { update } = useStore()
  const { room, market, items, finish } = design
  const spec = catalogue(market)
  const history = useHistory(items, (next) => update(design.id, { items: next }))
  const [mode, setMode] = useState<'plan' | 'space'>('plan')
  const [selected, setSelected] = useState<string | null>(null)
  const [wall, setWall] = useState<number | null>(null)
  const [tab, setTab] = useState<Tab>('cabinets')
  const [focus, setFocus] = useState('')
  const [message, setMessage] = useState<string>()
  const [view, setView] = useState(() => ({ turn: bestTurn(design), tilt: 32 }))
  const scene = useMemo<Scene>(() => ({ room, items, market, finish, selected, selectedWall: mode === 'plan' ? wall : null }), [room, items, market, finish, selected, wall, mode])
  const advice = useMemo(() => checks(room, market, items), [room, market, items])
  const item = items.find((i) => i.id === selected)

  /** Tapping a cabinet on the plan brings its settings to the top. */
  const pick = (id: string | null) => {
    setSelected(id)
    setMessage(undefined)
    if (id) {
      setTab('cabinets')
      setFocus(id)
    }
  }
  const commit = (next: Item[]) => {
    setMessage(undefined)
    history.commit(next)
  }
  const replace = (next: Item) => commit(items.map((i) => (i.id === next.id ? next : i)))
  const attempt = (next: Item) => {
    const reason = problem(room, market, next, items)
    if (reason) setMessage(reason)
    else replace(next)
  }
  const add = (kind: ItemKind) => {
    const next = addItem(room, market, items, kind, wall ?? undefined)
    if (!next) return setMessage(kind === 'island' ? `There is no space for an island with a ${formatLength(1000, market)} walkway around it.` : `There is no space left for a ${spec[kind].name.toLowerCase()}.`)
    commit([...items, next])
    setSelected(next.id)
  }
  const duplicate = (from: Item) => {
    const next = duplicateItem(room, market, items, from)
    if (!next) return setMessage(`There is no space for another ${spec[from.kind].name.toLowerCase()} this size.`)
    commit([...items, next])
    setSelected(next.id)
  }
  /** Moves an item to leave an exact gap. Returns the reason when it cannot. */
  const space = (from: Item, side: Side, size: number) => {
    const next = setGap(room, market, items, from, side, size)
    const reason = next ? problem(room, market, next, items) : 'It cannot move that way.'
    if (next && !reason) replace(next)
    return reason
  }
  const inRoom = async () => {
    try {
      await showInRoom(design)
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'The camera view did not open. Try again.')
    }
  }

  return (
    <Workspace
      step="Design"
      canvas={
        <View style={{ flex: 1 }}>
          <Sheet inset={6}>
            {mode === 'plan'
              ? <PlanCanvas scene={scene} onSelect={pick} onSelectWall={setWall} onMove={replace} />
              : <SpaceCanvas scene={scene} view={view} onView={setView} />}
          </Sheet>
          <View style={{ paddingHorizontal: 18, paddingBottom: 6, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <Choice light label="View" value={mode} onChange={setMode} options={[{ value: 'plan', label: 'Plan' }, { value: 'space', label: '3D' }]} />
            <View style={{ flexDirection: 'row', gap: 18 }}>
              {mode === 'space' ? <Button small kind="lineLight" label="Turn" hint="Turns the room a quarter" onPress={() => setView((v) => ({ ...v, turn: v.turn + 90 }))} /> : null}
              <Button small kind="lineLight" label="Undo" disabled={!history.canUndo} onPress={history.undo} />
              <Button small kind="lineLight" label="Redo" disabled={!history.canRedo} onPress={history.redo} />
            </View>
          </View>
        </View>
      }
      panel={`${tab} ${focus}`}
      tabs={<Choice<Tab> label="What to change" value={tab} onChange={setTab} options={[{ value: 'cabinets', label: 'Cabinets' }, { value: 'colours', label: 'Colours' }, { value: 'fittings', label: 'Fittings' }, { value: 'check', label: advice.length ? `Check ${advice.length}` : 'Check' }]} />}
      footer={
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button kind="line" label="Edit room" onPress={() => router.dismissTo({ pathname: '/room/[id]', params: { id: design.id } })} />
          <Button style={{ flex: 1 }} label="Request a quote" onPress={() => router.push({ pathname: '/quote/[id]', params: { id: design.id } })} />
        </View>
      }
    >
      {message ? <Notice>{message}</Notice> : null}

      {tab === 'cabinets' && item ? (
        <View style={{ gap: 14 }}>
          <View style={[styles.row, { justifyContent: 'space-between' }]}>
            <Title size={36} level={2}>{spec[item.kind].name}</Title>
            <Button small kind="line" label="Done" onPress={() => setSelected(null)} />
          </View>
          <Body tone="soft" size={14}>{item.wall === null ? 'Freestanding' : `${wallName(item.wall)}, ${formatLength(item.offset, market)} from its start`}. {formatWidth(spec[item.kind].depth, market)} deep.</Body>
          <Text style={styles.label}>Width</Text>
          <View style={styles.row}>
            {[...spec[item.kind].widths].sort((a, b) => a - b).map((w) => (
              <Chip key={w} label={formatWidth(w, market)} on={w === item.width} onPress={() => w !== item.width && attempt({ ...item, width: w })} />
            ))}
          </View>
          <View style={styles.fields}>
            {gaps(room, market, items, item).filter((g) => item.wall === null || g.side !== 'front').map((g) => (
              <LengthField key={item.id + g.side} label={SIDES[g.side]} value={g.size} market={market} allowZero style={{ flexGrow: 1, flexBasis: 130 }} onChange={(size) => space(item, g.side, size)} />
            ))}
          </View>
          <View style={styles.row}>
            {item.wall === null ? <Button small kind="line" label="Turn" onPress={() => attempt({ ...item, turned: !item.turned })} /> : null}
            <Button small kind="line" label="Duplicate" onPress={() => duplicate(item)} />
            <Button small kind="line" label="Remove" onPress={() => { commit(items.filter((i) => i.id !== item.id)); setSelected(null) }} />
          </View>
        </View>
      ) : null}

      {tab === 'cabinets' ? (
        <>
          <View style={{ gap: 14 }}>
            <Title size={36} level={2}>Add to the kitchen</Title>
            <Body tone="soft">{wall === null ? 'Tap a wall on the plan to choose where the next cabinet goes. Drag any cabinet to move it, or tap it to set exact spacing.' : `New cabinets go on ${wallName(wall)} when there is space.`}</Body>
            <Catalogue market={market} finish={finish} onAdd={add} />
          </View>
          <Section style={{ gap: 6 }}>
            <Title size={36} level={2}>Start over</Title>
            <Body tone="soft">Let the app arrange the cabinets for this room, or clear the plan. You can undo both.</Body>
            <View style={styles.row}>
              <Button small kind="line" label="Suggest a layout" onPress={() => { commit(suggest(room, market)); setSelected(null) }} />
              {items.length ? <Button small kind="line" label="Clear all" onPress={() => { commit([]); setSelected(null) }} /> : null}
            </View>
          </Section>
        </>
      ) : null}
      {tab === 'colours' ? <Boards finish={finish} onChange={(next) => update(design.id, { finish: next })} /> : null}
      {tab === 'fittings' ? <Fittings finish={finish} market={market} onChange={(next) => update(design.id, { finish: next })} /> : null}
      {tab === 'check' ? (
        <View style={{ gap: 16 }}>
          <Title size={36} level={2}>Layout check</Title>
          {advice.length ? advice.map((c) => <View key={c.text} style={{ borderTopWidth: 1, borderColor: C.line, paddingTop: 12 }}><Body tone={c.level === 'fix' ? 'clay' : 'ink'}>{c.text}</Body></View>) : <Body>Walkways, door swings and the distance between sink, hob and fridge all look good.</Body>}
          {canTapeOut() && items.length ? <Button label="See it in my room" hint="Shows the kitchen at full size through the camera" onPress={inRoom} /> : null}
        </View>
      ) : null}
    </Workspace>
  )
}

/** Pictures of each cabinet in the chosen colours. Tap one to add it. */
function Catalogue({ market, finish, onAdd }: { market: Design['market']; finish: Finish; onAdd: (kind: ItemKind) => void }) {
  const pictures = useMemo(() => KINDS.map((kind) => ({ kind, name: catalogue(market)[kind].name, drawing: itemDrawing(kind, market, finish) })), [market, finish])
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      {pictures.map(({ kind, name, drawing }) => (
        <Pressable key={kind} accessibilityRole="button" accessibilityLabel={`Add ${name.toLowerCase()}`} onPress={() => onAdd(kind)} style={({ pressed }) => ({ flexGrow: 1, flexBasis: '29%', maxWidth: '32%', gap: 8, opacity: pressed ? 0.7 : 1 })}>
          <View style={{ height: 104, padding: 14, backgroundColor: C.stone }}><DrawingView drawing={drawing} label="" /></View>
          <Text style={{ fontFamily: F.medium, fontSize: 13, lineHeight: 17, color: C.ink }}>{name}</Text>
        </Pressable>
      ))}
    </View>
  )
}
