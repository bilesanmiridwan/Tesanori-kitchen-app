import { router, useLocalSearchParams } from 'expo-router'
import { useMemo, useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { ADJUST, catalogue, specOf, type ItemKind } from '../../core/catalog'
import { bestTurn, itemDrawing, wallsToShow } from '../../core/drawing'
import { find } from '../../core/edit'
import { checks, duplicateItem, problem, suggest, type Design, type Item } from '../../core/layout'
import { decor, slotOf, slotsIn, type Finish, type Slot } from '../../core/materials'
import { OPENING_NAMES, wallName, walls, type OpeningKind } from '../../core/room'
import { formatLength, formatWidth } from '../../core/units'
import { canTapeOut, showInRoom } from '../../scanner'
import { useEditor } from '../../state/editor'
import { useStore } from '../../state/store'
import { shareDesign } from '../../share'
import { quarterTurn, spaceLens } from '../../core/view'
import { Properties } from '../../ui/Properties'
import { sameWall, Viewport, type Mode, type Tapped } from '../../ui/Viewport'
import { DrawingView } from '../../ui/DrawingView'
import { Body, Button, C, Chip, Choice, F, Group, IconButton, LengthField, Notice, Row, styles, Title } from '../../ui/kit'
import { Boards, Fittings, QuickBoards } from '../../ui/Finishes'
import { Missing, Workspace, type Tool } from '../../ui/Screen'

type Tab = 'cabinets' | 'room' | 'colours' | 'fittings' | 'check'
const KINDS: ItemKind[] = ['base', 'drawers', 'sink', 'hob', 'dishwasher', 'wall', 'hood', 'larder', 'fridge', 'island']

export default function DesignScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const design = useStore().designs.find((d) => d.id === id)
  return design ? <Editor design={design} /> : <Missing />
}

function Editor({ design }: { design: Design }) {
  const { update } = useStore()
  const { room, market, items, finish } = design
  const spec = catalogue(market)
  const editor = useEditor(design)
  const { selected, message, setMessage, clear, draft } = editor
  const [mode, setMode] = useState<Mode>(items.length ? 'space' : 'plan')
  const [tab, setTab] = useState<Tab>('cabinets')
  const [view, setView] = useState(() => ({ turn: bestTurn(design), tilt: 32 }))
  const [boards, setBoards] = useState<Slot>('lower')
  const [tapped, setTapped] = useState<Tapped | null>(null)
  const sides = wallsToShow(design)
  const [side, setSide] = useState(0)
  const facing = sides[side % sides.length]
  const advice = useMemo(() => checks(room, market, items), [room, market, items])
  const picked = find(editor.saved, selected)
  const item = picked?.type === 'item' ? picked.item : undefined

  /** In 3D, a tap picks what was touched and offers colours for that part of a cabinet. */
  const tap = (next: Tapped | null) => {
    setTapped(next?.slot ? next : null)
    if (next) editor.select(next.id ?? null)
  }
  const share = async () => {
    try {
      if ((await shareDesign(design)) === 'copied') setMessage('Link copied. Paste it in a message: whoever opens it gets their own copy of this kitchen.')
    } catch {
      setMessage('The link could not be copied. Try again.')
    }
  }
  const commit = (next: Item[]) => editor.commit({ room, items: next })
  const attempt = (next: Item) => {
    const reason = problem(room, market, next, items)
    if (reason) setMessage(reason)
    else commit(items.map((i) => (i.id === next.id ? next : i)))
  }
  /** Previews something new in the view that is open, turning 3D to face the wall it starts on. */
  const add = (kind: ItemKind | OpeningKind) => {
    setTapped(null)
    const next = editor.place(kind, mode === 'wall' ? facing : picked?.type === 'side' || picked?.type === 'partition' ? picked.wall.index : undefined)
    if (!next) {
      const name = kind === 'door' || kind === 'window' || kind === 'opening' ? OPENING_NAMES[kind] : spec[kind].name
      return setMessage(kind === 'island' ? `There is no space for an island with a ${formatLength(1000, market)} walkway around it.` : `There is no space left for ${/^[AEIOU]/.test(name) ? 'an' : 'a'} ${name.toLowerCase()}.`)
    }
    const it = find(next.plan, next.id)
    const on = it?.type === 'item' ? it.item.wall : it?.type === 'opening' ? it.opening.wall : null
    if (mode === 'wall' && (on === null || !sameWall(room, on, facing!))) setMode('space')
    if (mode !== 'plan' && on !== null) {
      const host = walls(room)[on]!
      let turn = view.turn
      for (let k = 0; k < 4 && !host.partition && !spaceLens(turn, view.tilt).sees(host); k++) turn = quarterTurn(room, turn)
      setView({ ...view, turn })
    }
  }
  const addWall = () => {
    setTapped(null)
    if (mode === 'wall') setMode('plan')
    editor.drawWall()
  }
  const duplicate = (from: Item) => {
    const next = duplicateItem(room, market, items, from)
    if (!next) return setMessage(`There is no space for another ${spec[from.kind].name.toLowerCase()} this size.`)
    commit([...items, next])
    editor.select(next.id)
  }
  const inRoom = async () => {
    try {
      await showInRoom(design)
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'The camera view did not open. Try again.')
    }
  }

  const dock = tapped?.slot ? <QuickBoards key={tapped.slot} slot={tapped.slot} finish={finish} onChange={(next) => update(design.id, { finish: next })} onMore={() => { setBoards(tapped.slot!); editor.select(null); setTapped(null); setTab('colours') }} /> : null
  const tools: Tool<Tab>[] = [
    { key: 'cabinets', label: 'Cabinets', icon: 'cabinets' },
    { key: 'room', label: 'Room', icon: 'walls' },
    { key: 'colours', label: 'Colours', icon: 'colours' },
    { key: 'fittings', label: 'Fittings', icon: 'fittings' },
    { key: 'check', label: 'Check', icon: 'check', badge: advice.length },
  ]
  return (
    <Workspace
      title={design.name}
      onBack={() => router.dismissTo('/')}
      next={{ label: 'Quote', onPress: () => router.push({ pathname: '/quote/[id]', params: { id: design.id } }) }}
      canvas={<Viewport editor={editor} finish={finish} mode={mode === 'wall' && facing === undefined ? 'plan' : mode} wall={facing} view={view} onView={setView} onTap={tap} dock={dock} />}
      away={draft !== null}
      floating={
        <>
          <View style={{ width: 146 }}><Choice light label="View" value={mode} onChange={(next) => { setMode(next); setTapped(null); if (draft?.what === 'wall' && next === 'wall') editor.cancel() }} options={[{ value: 'plan', label: 'Plan' }, { value: 'space', label: '3D' }, { value: 'wall', label: 'Wall' }]} /></View>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {mode === 'space' ? <IconButton light icon="turn" label="Turn" hint="Turns the room a quarter" onPress={() => { setTapped(null); setView((v) => ({ ...v, turn: quarterTurn(room, v.turn) })) }} /> : null}
            {mode === 'wall' && sides.length > 1 ? <IconButton light icon="next" label="Next wall" onPress={() => { setTapped(null); editor.select(null); setSide((s) => (s + 1) % sides.length) }} /> : null}
            <IconButton light icon="undo" label="Undo" disabled={!editor.canUndo} onPress={editor.undo} />
            <IconButton light icon="redo" label="Redo" disabled={!editor.canRedo} onPress={editor.redo} />
            <IconButton light icon="share" label="Share" hint="Sends a link to this kitchen" onPress={share} />
          </View>
        </>
      }
      message={message}
      onMessageDone={clear}
      tools={tools}
      tool={picked ? undefined : tab}
      onTool={(next) => { editor.select(null); setTapped(null); setTab(next) }}
      panel={selected && picked ? selected : tab}
    >
      {item ? (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Title level={2}>{spec[item.kind].name}</Title>
              <Body tone="soft" size={13}>{item.wall === null ? 'Freestanding' : wallName(item.wall, room)}, {formatWidth(specOf(market, item).depth, market)} deep</Body>
            </View>
            {item.wall === null ? <IconButton icon="turn" label="Turn" onPress={() => attempt({ ...item, turned: !item.turned })} /> : null}
            <IconButton icon="copy" label="Duplicate" onPress={() => duplicate(item)} />
            <IconButton icon="trash" label="Remove" onPress={() => { commit(items.filter((i) => i.id !== item.id)); editor.select(null) }} />
            <IconButton icon="close" label="Done" onPress={() => editor.select(null)} />
          </View>
          <View accessibilityRole="radiogroup" accessibilityLabel="Width" style={styles.row}>
            {[...spec[item.kind].widths].sort((a, b) => a - b).map((w) => (
              <Chip key={w} label={formatWidth(w, market)} on={w === item.width} onPress={() => w !== item.width && attempt({ ...item, width: w })} />
            ))}
          </View>
          {ADJUST[item.kind] ? (
            <View style={styles.fields}>
              {(['depth', 'height'] as const).map((size) => {
                const range = ADJUST[item.kind]?.[size]
                return range ? <LengthField key={`${item.id}${size}`} label={size === 'depth' ? 'Depth' : 'Height'} value={specOf(market, item)[size]} market={market} style={{ flexGrow: 1, flexBasis: 130 }} onChange={(mm) => {
                  if (mm < range[0] || mm > range[1]) return `Use ${formatLength(range[0], market)} to ${formatLength(range[1], market)}.`
                  const next = { ...item, [size]: mm }
                  const reason = problem(room, market, next, items)
                  if (!reason) commit(items.map((i) => (i.id === item.id ? next : i)))
                  return reason
                }} /> : null
              })}
            </View>
          ) : null}
          {slotOf(item.kind, market) ? <Group><Row icon="colours" name="Colour" value={decor(finish[slotOf(item.kind, market)!]).name} onPress={() => { setBoards(slotOf(item.kind, market)!); setTapped(null); editor.select(null); setTab('colours') }} /></Group> : null}
          <Body tone="soft" size={13}>Drag it on the drawing to move it, or tap a distance there to type it.</Body>
        </>
      ) : null}

      {picked && !item ? <Properties key={selected} editor={editor} /> : null}

      {!picked && tab === 'room' ? (
        <>
          <Body tone="soft" size={14}>Pick something to add, then drag it into place on the drawing. Tap a door, window or wall there to change it.</Body>
          <Group>
            <Row icon="walls" name="Add wall" end="plus" onPress={addWall} />
            <Row icon="door" name="Add door" end="plus" onPress={() => add('door')} />
            <Row icon="window" name="Add window" end="plus" onPress={() => add('window')} />
            <Row icon="opening" name="Add opening" note="A gap in the wall with no door." end="plus" onPress={() => add('opening')} />
          </Group>
          <Group><Row icon="ruler" name="Edit the room" note="Wall lengths and ceiling height." onPress={() => router.dismissTo({ pathname: '/room/[id]', params: { id: design.id } })} /></Group>
        </>
      ) : null}
      {!picked && tab === 'cabinets' ? (
        <>
          <Body tone="soft" size={14}>Tap a cabinet, then drag it into place on the drawing. Tap anything in the drawing to change it.</Body>
          <Catalogue market={market} finish={finish} onAdd={add} />
          <Group>
            <Row icon="wand" name="Suggest a layout" note="Arranges the cabinets for this room." onPress={() => commit(suggest(room, market))} />
            {items.length ? <Row icon="trash" name="Clear all cabinets" onPress={() => commit([])} /> : null}
          </Group>
        </>
      ) : null}
      {!picked && tab === 'colours' ? <><Group><Row icon="materials" name="Your materials" note="See everything together, then confirm each choice." onPress={() => router.push({ pathname: '/board/[id]', params: { id: design.id } })} /></Group><Boards key={boards} start={boards} slots={slotsIn(items)} finish={finish} onChange={(next) => update(design.id, { finish: next })} /></> : null}
      {!picked && tab === 'fittings' ? <Fittings finish={finish} market={market} onChange={(next) => update(design.id, { finish: next })} /> : null}
      {!picked && tab === 'check' ? (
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
