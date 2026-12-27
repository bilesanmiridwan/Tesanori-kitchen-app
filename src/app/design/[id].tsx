import { router, useLocalSearchParams } from 'expo-router'
import { useMemo, useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { catalogue, PALETTES, type ItemKind } from '../../core/catalog'
import { bestTurn, type Scene } from '../../core/drawing'
import { addItem, checks, problem, suggest, type Design, type Item } from '../../core/layout'
import { wallName } from '../../core/room'
import { formatLength, formatWidth } from '../../core/units'
import { useHistory, useStore } from '../../state/store'
import { PlanCanvas, SpaceCanvas } from '../../ui/Canvas'
import { Body, Button, C, Card, Choice, F, styles, Title } from '../../ui/kit'
import { Missing, Workspace } from '../../ui/Screen'

const KINDS: ItemKind[] = ['base', 'drawers', 'sink', 'hob', 'dishwasher', 'wall', 'hood', 'larder', 'fridge', 'island']

export default function DesignScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const design = useStore().designs.find((d) => d.id === id)
  return design ? <Editor design={design} /> : <Missing />
}

function Editor({ design }: { design: Design }) {
  const { update } = useStore()
  const { room, market, items, palette } = design
  const spec = catalogue(market)
  const history = useHistory(items, (next) => update(design.id, { items: next }))
  const [mode, setMode] = useState<'plan' | 'space'>('plan')
  const [selected, setSelected] = useState<string | null>(null)
  const [wall, setWall] = useState<number | null>(null)
  const [message, setMessage] = useState<string>()
  const [view, setView] = useState(() => ({ turn: bestTurn(design), tilt: 32 }))
  const scene = useMemo<Scene>(() => ({ room, items, market, palette, selected, selectedWall: mode === 'plan' ? wall : null }), [room, items, market, palette, selected, wall, mode])
  const advice = useMemo(() => checks(room, market, items), [room, market, items])
  const item = items.find((i) => i.id === selected)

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
  const nudge = market === 'US' ? 25 : 50

  return (
    <Workspace
      step="Design"
      canvas={
        <View style={{ flex: 1 }}>
          {mode === 'plan'
            ? <PlanCanvas scene={scene} onSelect={(i) => { setSelected(i); setMessage(undefined) }} onSelectWall={setWall} onMove={replace} />
            : <SpaceCanvas scene={scene} view={view} onView={setView} />}
          <View style={{ paddingHorizontal: 12, paddingVertical: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <Choice label="View" value={mode} onChange={setMode} options={[{ value: 'plan', label: 'Plan' }, { value: 'space', label: '3D' }]} />
            <View style={{ flexDirection: 'row', gap: 6 }}>
              {mode === 'space' ? <Button small kind="line" label="Turn" hint="Turns the room a quarter" onPress={() => setView((v) => ({ ...v, turn: v.turn + 90 }))} /> : null}
              <Button small kind="line" label="Undo" disabled={!history.canUndo} onPress={history.undo} />
              <Button small kind="line" label="Redo" disabled={!history.canRedo} onPress={history.redo} />
            </View>
          </View>
        </View>
      }
      footer={
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button kind="line" label="Edit room" onPress={() => router.dismissTo({ pathname: '/room/[id]', params: { id: design.id } })} />
          <Button style={{ flex: 1 }} label="Request a quote" onPress={() => router.push({ pathname: '/quote/[id]', params: { id: design.id } })} />
        </View>
      }
    >
      {message ? <View style={{ backgroundColor: C.sand, borderRadius: 12, padding: 14 }} accessibilityLiveRegion="polite"><Body>{message}</Body></View> : null}

      {item ? (
        <Card>
          <View style={[styles.row, { justifyContent: 'space-between' }]}>
            <Title size={24} level={2}>{spec[item.kind].name}</Title>
            <Button small kind="line" label="Done" onPress={() => setSelected(null)} />
          </View>
          <Body tone="soft" size={14}>{item.wall === null ? 'Freestanding' : `${wallName(item.wall)}, ${formatLength(item.offset, market)} from its start`}. {formatWidth(spec[item.kind].depth, market)} deep.</Body>
          <Text style={styles.label}>Width</Text>
          <View style={styles.row}>
            {[...spec[item.kind].widths].sort((a, b) => a - b).map((w) => (
              <Chip key={w} label={formatWidth(w, market)} on={w === item.width} onPress={() => w !== item.width && attempt({ ...item, width: w })} />
            ))}
          </View>
          <View style={styles.row}>
            {item.wall === null ? (
              <>
                {([['Left', -nudge, 0], ['Right', nudge, 0], ['Up', 0, -nudge], ['Down', 0, nudge]] as const).map(([label, dx, dy]) => (
                  <Button key={label} small kind="line" label={label} onPress={() => attempt({ ...item, x: item.x + dx, y: item.y + dy })} />
                ))}
                <Button small kind="line" label="Turn" onPress={() => attempt({ ...item, turned: !item.turned })} />
              </>
            ) : (
              ([['Move back', -nudge], ['Move along', nudge]] as const).map(([label, by]) => <Button key={label} small kind="line" label={label} onPress={() => attempt({ ...item, offset: item.offset + by })} />)
            )}
            <Button small kind="line" label="Remove" onPress={() => { commit(items.filter((i) => i.id !== item.id)); setSelected(null) }} />
          </View>
        </Card>
      ) : null}

      <View style={{ gap: 14 }}>
        <Title size={24} level={2}>Add to the kitchen</Title>
        <Body tone="soft">{wall === null ? 'Tap a wall on the plan to choose where the next cabinet goes. Drag any cabinet to move it.' : `New cabinets go on ${wallName(wall)} when there is space.`}</Body>
        <View style={styles.row}>{KINDS.map((k) => <Button key={k} small kind="line" label={spec[k].name} hint="Adds it to the kitchen" onPress={() => add(k)} />)}</View>
        <View style={styles.row}>
          <Button small label={items.length ? 'Suggest a new layout' : 'Suggest a layout'} onPress={() => { commit(suggest(room, market)); setSelected(null) }} />
          {items.length ? <Button small kind="line" label="Clear all" onPress={() => { commit([]); setSelected(null) }} /> : null}
        </View>
      </View>

      <View style={{ gap: 12 }}>
        <Title size={24} level={2}>Palette</Title>
        {PALETTES.map((p) => {
          const on = p.key === palette
          return (
            <Pressable key={p.key} accessibilityRole="radio" accessibilityLabel={`${p.name}. ${p.mood}`} accessibilityState={{ checked: on }} aria-checked={on} onPress={() => update(design.id, { palette: p.key })} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12, borderRadius: 14, borderWidth: on ? 2 : 1, borderColor: on ? C.forest : C.line, backgroundColor: C.card }}>
              <View style={{ width: 68, height: 48, borderRadius: 8, overflow: 'hidden', flexDirection: 'row' }}>
                {[p.cabinet, p.upper, p.worktop, p.splashback].map((s, i) => <View key={i} style={{ flex: 1, backgroundColor: s.color }} />)}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: F.serif, fontSize: 20, textTransform: 'uppercase', color: C.ink }}>{p.name}</Text>
                <Body tone="soft" size={13}>{on ? `${p.cabinet.name}, ${p.upper.name.toLowerCase()}, ${p.worktop.name.toLowerCase()}, ${p.hardware.name.toLowerCase()}` : p.mood}</Body>
              </View>
            </Pressable>
          )
        })}
        <Body tone="soft" size={13}>Colours are a guide on screen. We confirm samples with you.</Body>
      </View>

      <View style={{ gap: 10 }}>
        <Title size={24} level={2}>Layout check</Title>
        {advice.length ? advice.map((c) => <Body key={c.text} tone={c.level === 'fix' ? 'clay' : 'ink'}>{c.text}</Body>) : <Body>Walkways, door swings and the distance between sink, hob and fridge all look good.</Body>}
      </View>
    </Workspace>
  )
}

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="radio" accessibilityLabel={label} accessibilityState={{ checked: on }} aria-checked={on} onPress={onPress} style={{ minHeight: 44, minWidth: 60, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: on ? C.forest : C.line, backgroundColor: on ? C.forest : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontFamily: F.medium, fontSize: 14, color: on ? C.paper : C.ink }}>{label}</Text>
    </Pressable>
  )
}
