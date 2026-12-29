import { router, useLocalSearchParams } from 'expo-router'
import { useCallback, useMemo, useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { catalogue, type ItemKind } from '../../core/catalog'
import { bestTurn, itemDrawing, wallsToShow, type Scene } from '../../core/drawing'
import { addItem, checks, duplicateItem, gaps, problem, setGap, suggest, type Design, type Item, type Side } from '../../core/layout'
import { slotsIn, type Finish, type Slot } from '../../core/materials'
import { wallName } from '../../core/room'
import { formatLength, formatWidth } from '../../core/units'
import { canTapeOut, showInRoom } from '../../scanner'
import { useHistory, useStore } from '../../state/store'
import { shareDesign } from '../../share'
import { PlanCanvas, SpaceCanvas, WallCanvas, type Tapped } from '../../ui/Canvas'
import { DrawingView } from '../../ui/DrawingView'
import { Body, Button, C, Chip, Choice, F, Group, IconButton, LengthField, Notice, Row, styles, Title } from '../../ui/kit'
import { Boards, Fittings, QuickBoards } from '../../ui/Finishes'
import { Missing, Workspace, type Tool } from '../../ui/Screen'

type Tab = 'cabinets' | 'colours' | 'fittings' | 'check'
const KINDS: ItemKind[] = ['base', 'drawers', 'sink', 'hob', 'dishwasher', 'wall', 'hood', 'larder', 'fridge', 'island']

const SIDES: Record<Side, string> = { left: 'Space left', right: 'Space right', front: 'Space in front', back: 'Space behind' }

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
  const [mode, setMode] = useState<'plan' | 'space' | 'wall'>(items.length ? 'space' : 'plan')
  const [selected, setSelected] = useState<string | null>(null)
  const [wall, setWall] = useState<number | null>(null)
  const [tab, setTab] = useState<Tab>('cabinets')
  const [message, setMessage] = useState<string>()
  const [view, setView] = useState(() => ({ turn: bestTurn(design), tilt: 32 }))
  const [boards, setBoards] = useState<Slot>('lower')
  const [tapped, setTapped] = useState<Tapped | null>(null)
  const scene = useMemo<Scene>(() => ({ room, items, market, finish, selected, selectedWall: mode === 'plan' ? wall : null }), [room, items, market, finish, selected, wall, mode])
  const sides = wallsToShow(design)
  const [side, setSide] = useState(0)
  const facing = sides[side % sides.length]
  const advice = useMemo(() => checks(room, market, items), [room, market, items])
  const item = items.find((i) => i.id === selected)

  /** Tapping a cabinet on the plan opens its own settings in place of the tool. */
  const pick = (id: string | null) => {
    setSelected(id)
    setMessage(undefined)
  }
  /** In 3D, a tap picks the cabinet and offers colours for the part that was touched. */
  const tap = (next: Tapped | null) => {
    setTapped(next?.slot ? next : null)
    if (next) pick(next.id ?? null)
  }
  const share = async () => {
    try {
      if ((await shareDesign(design)) === 'copied') setMessage('Link copied. Paste it in a message: whoever opens it gets their own copy of this kitchen.')
    } catch {
      setMessage('The link could not be copied. Try again.')
    }
  }
  const clear = useCallback(() => setMessage(undefined), [])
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

  const dock = tapped?.slot ? <QuickBoards key={tapped.slot} slot={tapped.slot} finish={finish} onChange={(next) => update(design.id, { finish: next })} onMore={() => { setBoards(tapped.slot!); setSelected(null); setTapped(null); setTab('colours') }} /> : null
  const tools: Tool<Tab>[] = [
    { key: 'cabinets', label: 'Cabinets', icon: 'cabinets' },
    { key: 'colours', label: 'Colours', icon: 'colours' },
    { key: 'fittings', label: 'Fittings', icon: 'fittings' },
    { key: 'check', label: 'Check', icon: 'check', badge: advice.length },
  ]
  return (
    <Workspace
      title={design.name}
      onBack={() => router.dismissTo('/')}
      next={{ label: 'Quote', onPress: () => router.push({ pathname: '/quote/[id]', params: { id: design.id } }) }}
      canvas={mode === 'plan' ? <PlanCanvas scene={scene} onSelect={pick} onSelectWall={setWall} onMove={replace} /> : mode === 'wall' && facing !== undefined ? <WallCanvas scene={scene} wall={facing} onTap={tap} dock={dock} /> : <SpaceCanvas scene={scene} view={view} onView={setView} onTap={tap} dock={dock} />}
      floating={
        <>
          <View style={{ width: 146 }}><Choice light label="View" value={mode} onChange={(next) => { setMode(next); setTapped(null) }} options={[{ value: 'plan', label: 'Plan' }, { value: 'space', label: '3D' }, { value: 'wall', label: 'Wall' }]} /></View>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {mode === 'space' ? <IconButton light icon="turn" label="Turn" hint="Turns the room a quarter" onPress={() => { setTapped(null); setView((v) => ({ ...v, turn: v.turn + 90 })) }} /> : null}
            {mode === 'wall' && sides.length > 1 ? <IconButton light icon="next" label="Next wall" onPress={() => { setTapped(null); setSelected(null); setSide((s) => (s + 1) % sides.length) }} /> : null}
            <IconButton light icon="undo" label="Undo" disabled={!history.canUndo} onPress={history.undo} />
            <IconButton light icon="redo" label="Redo" disabled={!history.canRedo} onPress={history.redo} />
            <IconButton light icon="share" label="Share" hint="Sends a link to this kitchen" onPress={share} />
          </View>
        </>
      }
      message={message}
      onMessageDone={clear}
      tools={tools}
      tool={item ? undefined : tab}
      onTool={(next) => { setSelected(null); setTapped(null); setTab(next) }}
      panel={item ? item.id : tab}
    >
      {item ? (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Title level={2}>{spec[item.kind].name}</Title>
              <Body tone="soft" size={13}>{item.wall === null ? 'Freestanding' : wallName(item.wall)}, {formatWidth(spec[item.kind].depth, market)} deep</Body>
            </View>
            {item.wall === null ? <IconButton icon="turn" label="Turn" onPress={() => attempt({ ...item, turned: !item.turned })} /> : null}
            <IconButton icon="copy" label="Duplicate" onPress={() => duplicate(item)} />
            <IconButton icon="trash" label="Remove" onPress={() => { commit(items.filter((i) => i.id !== item.id)); setSelected(null) }} />
            <IconButton icon="close" label="Done" onPress={() => setSelected(null)} />
          </View>
          <View accessibilityRole="radiogroup" accessibilityLabel="Width" style={styles.row}>
            {[...spec[item.kind].widths].sort((a, b) => a - b).map((w) => (
              <Chip key={w} label={formatWidth(w, market)} on={w === item.width} onPress={() => w !== item.width && attempt({ ...item, width: w })} />
            ))}
          </View>
          <View style={styles.fields}>
            {gaps(room, market, items, item).filter((g) => item.wall === null || g.side !== 'front').map((g) => (
              <LengthField key={item.id + g.side} label={SIDES[g.side]} value={g.size} market={market} allowZero style={{ flexGrow: 1, flexBasis: 130 }} onChange={(size) => space(item, g.side, size)} />
            ))}
          </View>
        </>
      ) : null}

      {!item && tab === 'cabinets' ? (
        <>
          <Body tone="soft" size={14}>{mode !== 'plan' ? 'Tap a cabinet below to add it. Tap anything in the picture to change it.' : wall === null ? 'Tap a cabinet to add it. Tap a wall on the plan first to choose where it goes.' : `New cabinets go on ${wallName(wall)} when there is space.`}</Body>
          <Catalogue market={market} finish={finish} onAdd={add} />
          <Group>
            <Row icon="wand" name="Suggest a layout" note="Arranges the cabinets for this room." onPress={() => commit(suggest(room, market))} />
            <Row icon="walls" name="Edit the room" note="Walls, doors and windows." onPress={() => router.dismissTo({ pathname: '/room/[id]', params: { id: design.id } })} />
            {items.length ? <Row icon="trash" name="Clear all cabinets" onPress={() => commit([])} /> : null}
          </Group>
        </>
      ) : null}
      {!item && tab === 'colours' ? <><Group><Row icon="materials" name="Your materials" note="See everything together, then confirm each choice." onPress={() => router.push({ pathname: '/board/[id]', params: { id: design.id } })} /></Group><Boards key={boards} start={boards} slots={slotsIn(items)} finish={finish} onChange={(next) => update(design.id, { finish: next })} /></> : null}
      {!item && tab === 'fittings' ? <Fittings finish={finish} market={market} onChange={(next) => update(design.id, { finish: next })} /> : null}
      {!item && tab === 'check' ? (
        <>
          {advice.length ? <Group title="Worth a look">{advice.map((c) => <Row key={c.text} name={c.level === 'fix' ? 'Needs fixing' : 'Suggestion'} note={c.text} />)}</Group> : <Notice>Walkways, door swings and the distance between sink, hob and fridge all look good.</Notice>}
          {canTapeOut() && items.length ? <Button icon="camera" label="See it in my room" hint="Shows the kitchen at full size through the camera" onPress={inRoom} /> : null}
        </>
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
        <Pressable key={kind} accessibilityRole="button" accessibilityLabel={`Add ${name.toLowerCase()}`} onPress={() => onAdd(kind)} style={({ pressed }) => ({ flexGrow: 1, flexBasis: '29%', maxWidth: '32%', gap: 6, opacity: pressed ? 0.7 : 1 })}>
          <View style={{ height: 88, padding: 12, borderRadius: 16, backgroundColor: C.white }}><DrawingView drawing={drawing} label="" /></View>
          <Text style={{ fontFamily: F.medium, fontSize: 12, lineHeight: 16, color: C.ink, textAlign: 'center' }}>{name}</Text>
        </Pressable>
      ))}
    </View>
  )
}
