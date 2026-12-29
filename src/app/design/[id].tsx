import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useMemo, useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { ADJUST, catalogue, specOf, type ItemKind } from '../../core/catalog'
import { bestTurn, itemDrawing, wallsToShow } from '../../core/drawing'
import { find } from '../../core/edit'
import { checks, duplicateItem, problem, suggest, type Design, type Item } from '../../core/layout'
import { addCustom, assign, cautions, changes, repaint, scopes, tidy, type Paint, type Scope } from '../../core/assign'
import { choice, PALETTES, PARTS, presetFinish, SLOTS, slotsIn, valueLabel, valueOn, withBoard, zoneOf, type ChoiceKey, type Custom, type Finish, type Part, type Slot } from '../../core/materials'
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
import { Palettes } from '../../ui/Finishes'
import { Current, CustomForm, Fittings, MaterialList } from '../../ui/Picker'
import { Missing, Workspace, type Tool } from '../../ui/Screen'

/** Finishes being tried on the drawing. Nothing is saved until the person agrees. */
type Trial = { kind: 'part'; item: string; part: Part; value: string; custom?: Custom } | { kind: 'look'; name: string; finish: Finish }
type Tab = 'cabinets' | 'room' | 'colours' | 'fittings' | 'check'
const KINDS: ItemKind[] = ['base', 'drawers', 'sink', 'hob', 'dishwasher', 'wall', 'hood', 'larder', 'fridge', 'island']

export default function DesignScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const design = useStore().designs.find((d) => d.id === id)
  return design ? <Editor design={design} /> : <Missing />
}

function Editor({ design }: { design: Design }) {
  const { offer, setOffer } = useStore()
  const { room, market, items, finish, sure } = design
  const spec = catalogue(market)
  const editor = useEditor(design)
  // A look that was picked elsewhere is tried on here first.
  const offered = offer?.id === design.id ? offer : null
  const { selected, message, setMessage, clear, draft } = editor
  const [mode, setMode] = useState<Mode>(items.length ? 'space' : 'plan')
  const [tab, setTab] = useState<Tab>(offered ? 'colours' : 'cabinets')
  const [view, setView] = useState(() => ({ turn: bestTurn(design), tilt: 32 }))
  const [boards, setBoards] = useState<Slot>('lower')
  const [part, setPart] = useState<Part>('front')
  const [step, setStep] = useState<'now' | 'replace' | 'custom'>('now')
  const [reach, setReach] = useState<Scope>('one')
  const [trial, setTrial] = useState<Trial | null>(offered ? { kind: 'look', name: offered.name, finish: offered.finish } : null)
  const sides = wallsToShow(design)
  const [side, setSide] = useState(0)
  const facing = sides[side % sides.length]
  const advice = useMemo(() => checks(room, market, items), [room, market, items])
  const picked = find(editor.saved, selected)
  const item = picked?.type === 'item' ? picked.item : undefined

  const place = { room, market }
  const parts = item ? (Object.keys(PARTS) as Part[]).filter((p) => zoneOf(p, item.kind, market) && !(p === 'pull' && finish.opening === 'push')) : []
  const shown = parts.includes(part) ? part : parts[0]
  const value = item && shown ? valueOn(finish, item, shown, market)! : null
  const zone = item && shown ? zoneOf(shown, item.kind, market) : null
  /** Which confirmed choice a surface belongs to. */
  const keyOf = (paint: Paint, id: string, p: Part): ChoiceKey => {
    const it = paint.items.find((i) => i.id === id)!
    const z = zoneOf(p, it.kind, market)!
    return it.own?.[p] ? `own:${p}:${it.own[p]}` : z === 'pull' ? 'opening' : z
  }
  const on = trial?.kind === 'part' ? items.find((i) => i.id === trial.item) : undefined
  // Picked for a whole zone, there is no selected cabinet, so the one being tried on says how far it reaches.
  const from = item ?? on
  const face = item ? shown : trial?.kind === 'part' ? trial.part : undefined
  const reaches = from && face ? scopes(place, items, from, face) : []
  const scope = reaches.some((s) => s.scope === reach) ? reach : 'one'
  const paint = useMemo<Paint | null>(() => {
    if (!trial) return null
    if (trial.kind === 'look') return { finish: trial.finish, items: repaint(items) }
    const it = items.find((i) => i.id === trial.item)
    return it ? assign({ room, market }, { finish: trial.custom ? addCustom(finish, trial.custom) : finish, items }, it, trial.part, trial.value, scope) : null
  }, [trial, items, finish, scope, room, market])
  const drop = () => setTrial(null)
  /** Puts every panel back, for example when something else is picked. */
  const rest = () => { setStep('now'); setTrial(null) }

  // The offer is taken up in this screen's first state, so it is not offered twice.
  useEffect(() => {
    setOffer(null)
  }, [setOffer])

  /** A tap picks what was touched, and shows the material of exactly that surface. */
  const tap = (next: Tapped | null) => {
    if (!next) return
    rest()
    editor.select(next.id ?? null)
    if (next.slot) setPart(next.slot === 'worktop' || next.slot === 'splashback' ? next.slot : 'front')
  }
  const tryOn = (next: string, custom?: Custom) => {
    if (!item || !shown) return
    if (mode === 'plan') setMode('space')
    setTrial({ kind: 'part', item: item.id, part: shown, value: next, custom })
  }
  const save = (next: Finish) => editor.commit({ room, items, finish: next })
  const unset = shown === 'pull' && !finish.pull && !item?.own?.pull
  const keep = () => {
    if (!item || !shown) return
    if (unset) return setMessage('Tap Replace to choose a handle first.')
    const key = keyOf({ finish, items }, item.id, shown)
    editor.commit({ room, items, finish, sure: { ...sure, [key]: choice(finish, key) } })
    setMessage('Kept. It is in your finish schedule now.')
  }
  const agree = () => {
    if (!trial || !paint) return
    const next = tidy(paint)
    if (trial.kind === 'look') {
      editor.commit({ room, ...next })
      setMessage(`${trial.name} is on. Confirm each material when you are happy with it.`)
    } else {
      const key = keyOf(next, trial.item, trial.part)
      // Going back to what the rest of the zone has is not a yes to the whole zone.
      const whole = key.startsWith('own:') || scope === 'zone' || reaches.length === 1
      editor.commit({ room, ...next, ...(whole ? { sure: { ...sure, [key]: choice(next.finish, key) } } : null) })
      setMessage(whole ? 'Changed and confirmed. It is in your finish schedule now.' : 'Changed.')
    }
    rest()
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
    rest()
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
    rest()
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

  const list = trial?.kind === 'look' && paint ? changes(market, { finish, items }, paint.finish) : []
  const dock = trial && paint ? (
    <TryBar
      title={trial.kind === 'look' ? trial.name : valueLabel(paint.finish, trial.part, trial.value).name}
      note={trial.kind === 'look' ? 'Only finishes change. Nothing moves or changes size.' : `${PARTS[trial.part]}: ${reaches.find((s) => s.scope === scope)?.label.replace(/^This/, 'this') ?? ''}`}
      warn={trial.kind === 'look' ? list.flatMap((c) => c.note ?? []) : cautions(place, paint.finish, trial.part, trial.value, on ? (reaches.find((s) => s.scope === scope)?.items ?? [on]) : [], finish, items)}
      onCancel={drop} onUse={agree}
    />
  ) : null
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
      canvas={<Viewport editor={editor} finish={finish} mode={mode === 'wall' && facing === undefined ? 'plan' : mode} wall={facing} view={view} onView={setView} onTap={tap} trial={paint} dock={dock} />}
      away={draft !== null}
      floating={
        <>
          <View style={{ width: 146 }}><Choice light label="View" value={mode} onChange={(next) => { setMode(next); if (draft?.what === 'wall' && next === 'wall') editor.cancel() }} options={[{ value: 'plan', label: 'Plan' }, { value: 'space', label: '3D' }, { value: 'wall', label: 'Wall' }]} /></View>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {mode === 'space' ? <IconButton light icon="turn" label="Turn" hint="Turns the room a quarter" onPress={() => { setView((v) => ({ ...v, turn: quarterTurn(room, v.turn) })) }} /> : null}
            {mode === 'wall' && sides.length > 1 ? <IconButton light icon="next" label="Next wall" onPress={() => { rest(); editor.select(null); setSide((s) => (s + 1) % sides.length) }} /> : null}
            <IconButton light icon="undo" label="Undo" disabled={!editor.canUndo || !!trial} onPress={editor.undo} />
            <IconButton light icon="redo" label="Redo" disabled={!editor.canRedo || !!trial} onPress={editor.redo} />
            <IconButton light icon="share" label="Share" hint="Sends a link to this kitchen" onPress={share} />
          </View>
        </>
      }
      message={message}
      onMessageDone={clear}
      tools={tools}
      tool={picked ? undefined : tab}
      onTool={(next) => { editor.select(null); rest(); setTab(next) }}
      panel={selected && picked ? `${selected} ${step}` : tab}
    >
      {item && shown && value && zone && step !== 'now' ? (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <IconButton icon="back" label="Back to the cabinet" onPress={rest} />
            <View style={{ flex: 1 }}>
              <Title level={2}>{step === 'custom' ? 'Add custom' : 'Replace'}</Title>
              <Body tone="soft" size={13}>{PARTS[shown]}, now {valueLabel(finish, shown, value).name}</Body>
            </View>
          </View>
          <Group title="Change it on">{reaches.map((s) => <Row key={s.scope} name={s.label} on={s.scope === scope} onPress={() => setReach(s.scope)} />)}</Group>
          {step === 'custom'
            ? <CustomForm category={shown} market={market} onSave={(c) => tryOn(`${c.id} x`, c)} />
            : <MaterialList part={shown} slot={zone} finish={finish} value={trial?.kind === 'part' ? trial.value : value} market={market} onPick={(v) => tryOn(v)} />}
        </>
      ) : item ? (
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
          {shown && value && zone ? (
            <View style={{ gap: 10 }}>
              {parts.length > 1 ? <View accessibilityRole="radiogroup" accessibilityLabel="Surface" style={styles.row}>{parts.map((p) => <Chip key={p} label={PARTS[p]} on={p === shown} onPress={() => setPart(p)} />)}</View> : null}
              <Current finish={finish} part={shown} slot={zone} value={value} unset={unset} sure={!unset && sure?.[keyOf({ finish, items }, item.id, shown)] === choice(finish, keyOf({ finish, items }, item.id, shown))} />
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Button small kind="line" style={{ flex: 1, paddingHorizontal: 8 }} label="Keep" hint="Confirms this material for the finish schedule" onPress={keep} />
                <Button small style={{ flex: 1, paddingHorizontal: 8 }} label="Replace" hint="Shows other materials for this surface" onPress={() => setStep('replace')} />
                <Button small kind="line" style={{ flex: 1.2, paddingHorizontal: 8 }} label="Add custom" hint="Adds a material the catalogue does not have" onPress={() => setStep('custom')} />
              </View>
            </View>
          ) : null}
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
      {!picked && tab === 'colours' ? (
        <>
          <Group>
            <Row icon="materials" name="Your materials" note="Confirm each choice, arrange a moodboard and see the finish schedule." onPress={() => router.push({ pathname: '/board/[id]', params: { id: design.id } })} />
          </Group>
          {trial?.kind === 'look' ? (
            <Group title={`${trial.name} would change`}>
              {list.length ? list.map((c) => <Row key={c.zone} name={`${c.label}: ${c.to}`} note={`Now ${c.from}.${c.note ? ` ${c.note}` : ''}`} />) : <Row name="Nothing" note="Your kitchen already has these finishes." />}
            </Group>
          ) : null}
          <View style={{ gap: 8 }}>
            <Text style={styles.label}>Whole kitchen looks</Text>
            <Palettes chosen={trial?.kind === 'look' ? trial.finish.preset : finish.preset} onPick={(key) => { if (mode === 'plan') setMode('space'); const next = presetFinish(key, finish); setTrial({ kind: 'look', name: LOOK_NAMES[key] ?? 'This look', finish: next }) }} />
          </View>
          <Body tone="soft" size={14}>Or tap a cabinet, worktop or splashback in the drawing to change just that.</Body>
          <ZoneList design={design} slots={slotsIn(items)} boards={boards} onBoards={(s) => { setBoards(s); drop() }} onPick={(slot, v) => {
            const p: Part = slot === 'worktop' || slot === 'splashback' ? slot : 'front'
            const first = items.find((i) => zoneOf(p, i.kind, market) === slot)
            const [id, family] = v.split(' ') as [string, Finish['made'][Slot]]
            if (!first) return save(withBoard(finish, slot, id, family))
            if (mode === 'plan') setMode('space')
            setTrial({ kind: 'part', item: first.id, part: p, value: v })
            setReach('zone')
          }} />
        </>
      ) : null}
      {!picked && tab === 'fittings' ? <Fittings design={design} onChange={save} /> : null}
      {!picked && tab === 'check' ? (
        <>
          {advice.length ? <Group title="Worth a look">{advice.map((c) => <Row key={c.text} name={c.level === 'fix' ? 'Needs fixing' : 'Suggestion'} note={c.text} />)}</Group> : <Notice>Walkways, door swings and the distance between sink, hob and fridge all look good.</Notice>}
          {canTapeOut() && items.length ? <Button icon="camera" label="See it in my room" hint="Shows the kitchen at full size through the camera" onPress={inRoom} /> : null}
        </>
      ) : null}
    </Workspace>
  )
}

const LOOK_NAMES = Object.fromEntries(PALETTES.map((p) => [p.key, p.name]))
/** The material each zone has, and everything it could have instead. */
function ZoneList({ design, slots, boards, onBoards, onPick }: { design: Design; slots: Slot[]; boards: Slot; onBoards: (s: Slot) => void; onPick: (slot: Slot, value: string) => void }) {
  const { finish, market } = design
  const slot = slots.includes(boards) ? boards : slots[0]!
  const part: Part = slot === 'worktop' || slot === 'splashback' ? slot : 'front'
  const value = choice(finish, slot)
  return (
    <>
      <View accessibilityRole="radiogroup" accessibilityLabel="Part to change" style={styles.row}>{slots.map((s) => <Chip key={s} label={SLOTS[s]} on={s === slot} onPress={() => onBoards(s)} />)}</View>
      <Current finish={finish} part={part} slot={slot} value={value} sure={design.sure?.[slot] === value} />
      <MaterialList key={slot} part={part} slot={slot} finish={finish} value={value} market={market} onPick={(v) => onPick(slot, v)} />
    </>
  )
}

/** Names what is being tried and what it means, with the two ways out. */
function TryBar({ title, note, warn, onCancel, onUse }: { title: string; note: string; warn: string[]; onCancel: () => void; onUse: () => void }) {
  return (
    <View testID="trial" style={{ width: '100%', maxWidth: 520, flexDirection: 'row', alignItems: 'center', gap: 8, padding: 8, paddingLeft: 16, borderRadius: 26, backgroundColor: C.paper }}>
      <View accessibilityLiveRegion="polite" style={{ flex: 1 }}>
        <Text style={{ fontFamily: F.bold, fontSize: 14, lineHeight: 19, color: C.ink }}>{title}</Text>
        <Body size={12.5} tone="soft">{note}</Body>
        {warn.map((w) => <Body key={w} size={12.5} tone="clay">{w}</Body>)}
      </View>
      <Button small kind="line" label="Cancel" onPress={onCancel} />
      <Button small label="Apply" onPress={onUse} />
    </View>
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
