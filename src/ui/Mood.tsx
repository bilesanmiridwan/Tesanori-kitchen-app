import { useMemo, useRef, useState } from 'react'
import { Image, Pressable, Text, View } from 'react-native'
import type { Design, Mood, Option, Tile } from '../core/layout'
import { BOARD, faces, sameFinishes, scaled, settle, snapshot, strip, tiles, withOption, without, type Face } from '../core/mood'
import { bestTurn, cropped, spaceDrawing } from '../core/drawing'
import { finishName } from '../core/materials'
import { pickPicture } from '../picture'
import { DrawingView } from './DrawingView'
import { Body, Button, C, F, Field, Group, Notice, Row, styles } from './kit'
import { Popup } from './Screen'

const MOST = 12
const NONE: string[] = []

/** The board itself. Without `onChange` it is only a picture. */
export function MoodView({ design, chosen, onChoose, onChange }: { design: Design; chosen?: string | null; onChoose?: (ref: string | null) => void; onChange?: (tiles: Tile[]) => void }) {
  const [width, setWidth] = useState(0)
  const [held, setHeld] = useState<{ ref: string; dx: number; dy: number } | null>(null)
  const press = useRef<{ x: number; y: number; moved: boolean } | null>(null)
  const list = useMemo(() => faces(design), [design])
  const all = useMemo(() => tiles(design, list), [design, list])
  const small = width < 260
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ width: '100%', aspectRatio: 1 / BOARD, borderRadius: small ? 12 : 22, overflow: 'hidden', backgroundColor: C.stone }}>
      {width ? all.map((t) => {
        const f = list.find((x) => x.ref === t.ref)!
        const on = chosen === t.ref
        const at = held?.ref === t.ref ? settle({ ...t, x: t.x + held.dx, y: t.y + held.dy }) : t
        return (
          <View
            key={t.ref}
            testID={`tile-${t.ref}`}
            accessible={!!onChange}
            accessibilityRole={onChange ? 'button' : undefined}
            accessibilityLabel={`${f.title}${f.note ? `, ${f.note}` : ''}`}
            accessibilityState={onChange ? { selected: on } : undefined}
            accessibilityActions={onChange ? [{ name: 'activate' }] : undefined}
            onAccessibilityAction={() => onChoose?.(t.ref)}
            onStartShouldSetResponder={() => !!onChange}
            onMoveShouldSetResponder={() => !!onChange}
            onResponderTerminationRequest={() => false}
            onResponderGrant={(e) => { press.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY, moved: false }; onChoose?.(t.ref) }}
            onResponderMove={(e) => {
              const was = press.current
              if (!was) return
              const [dx, dy] = [e.nativeEvent.pageX - was.x, e.nativeEvent.pageY - was.y]
              if (!was.moved && Math.hypot(dx, dy) < 5) return
              was.moved = true
              setHeld({ ref: t.ref, dx: dx / width, dy: dy / width })
            }}
            onResponderRelease={() => {
              if (press.current?.moved && held) onChange?.(all.map((o) => (o.ref === t.ref ? at : o)))
              press.current = null
              setHeld(null)
            }}
            onResponderTerminate={() => { press.current = null; setHeld(null) }}
            style={{ position: 'absolute', left: at.x * width, top: at.y * width, width: at.w * width, height: at.h * width, backgroundColor: C.white, borderRadius: small ? 3 : 8, overflow: 'hidden', borderWidth: on ? 2.5 : 1, borderColor: on ? C.terracotta : C.line, ...(onChange ? { touchAction: 'none', cursor: held ? 'grabbing' : 'grab', userSelect: 'none' } : null) } as object}
          >
            <Inside face={f} width={at.w * width} height={at.h * width - (small ? 0 : 34)} />
            {small ? null : (
              <View style={{ height: 34, paddingHorizontal: 7, justifyContent: 'center', backgroundColor: C.white }}>
                <Text numberOfLines={1} style={{ fontFamily: F.medium, fontSize: 11, lineHeight: 14, color: C.ink }}>{f.title}</Text>
                {f.note ? <Text numberOfLines={1} style={{ fontFamily: F.sans, fontSize: 10, lineHeight: 13, color: C.soft }}>{f.note}</Text> : null}
              </View>
            )}
          </View>
        )
      }) : null}
    </View>
  )
}

function Inside({ face, width, height }: { face: Face; width: number; height: number }) {
  if (height <= 0) return null
  if (face.image) return <Image source={{ uri: face.image }} resizeMode="cover" accessibilityIgnoresInvertColors style={{ width: '100%', height, pointerEvents: 'none' }} />
  if (!face.drawing) return null
  if (!face.fill) return <View style={{ height, padding: 6, pointerEvents: 'none' }}><DrawingView drawing={face.drawing} label="" /></View>
  // Swatches fill the tile: draw them as large as its longer side and let the tile cut off the rest.
  const side = Math.max(width, height)
  return <View style={{ height, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}><View style={{ width: side, height: side }}><DrawingView drawing={face.drawing} label="" /></View></View>
}

/** Arrange the board, add pictures, and keep alternatives to compare. */
export function Moodboard({ design, onChange }: { design: Design; onChange: (change: Partial<Design>) => void }) {
  const [chosen, setChosen] = useState<string | null>(null)
  const [note, setNote] = useState<string>()
  const [naming, setNaming] = useState<string | null>(null)
  const [comparing, setComparing] = useState<Option | null>(null)
  const list = useMemo(() => faces(design), [design])
  const all = tiles(design, list)
  const hidden = design.mood?.hidden ?? NONE
  const mood: Mood = { tiles: all, hidden }
  const options = design.options ?? []
  const now = all.find((t) => t.ref === chosen)
  const off = list.filter((f) => hidden.includes(f.ref))
  const save = (next: Tile[]) => onChange({ mood: { tiles: next, hidden } })
  const swap = (next: Tile) => save(all.map((t) => (t.ref === next.ref ? next : t)))

  const add = async () => {
    setNote(undefined)
    if ((design.pictures?.length ?? 0) >= MOST) return setNote(`A kitchen holds up to ${MOST} pictures. Delete one first.`)
    try {
      const picked = await pickPicture()
      if (!picked) return
      const id = `pic:${Date.now().toString(36)}`
      onChange({ pictures: [...(design.pictures ?? []), { id, name: 'Your picture', ...picked }] })
      setChosen(id)
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'This picture could not be opened.')
    }
  }
  const take = () => {
    if (!chosen) return
    if (chosen.startsWith('pic:') ) onChange({ pictures: design.pictures?.filter((p) => p.id !== chosen), mood: { tiles: all.filter((t) => t.ref !== chosen), hidden } })
    else onChange({ mood: without(mood, chosen) })
    setChosen(null)
  }
  const keep = () => {
    const name = naming?.trim()
    if (!name) return
    onChange({ options: [...options, snapshot({ ...design, mood }, `o${Date.now().toString(36)}`, name)] })
    setNaming(null)
  }
  const use = (option: Option) => {
    const next = withOption(design, option)
    // The one on screen is never lost by trying another.
    const known = options.some((o) => sameFinishes(design, o))
    onChange({ items: next.items, finish: next.finish, mood: next.mood, ...(known ? null : { options: [...options, snapshot({ ...design, mood }, `o${Date.now().toString(36)}`, `Before ${option.name}`)] }) })
    setComparing(null)
    setNote(`${option.name} is on your kitchen now.${known ? '' : ' What you had is saved as an alternative.'}`)
  }
  return (
    <>
      {note ? <Notice>{note}</Notice> : null}
      <MoodView design={design} chosen={chosen} onChoose={setChosen} onChange={save} />
      {now ? (
        <View accessibilityRole="toolbar" accessibilityLabel={`Change ${list.find((f) => f.ref === chosen)?.title}`} style={styles.row}>
          <Button small kind="line" label="Smaller" onPress={() => swap(scaled(now, 0.85))} />
          <Button small kind="line" label="Bigger" onPress={() => swap(scaled(now, 1.18))} />
          <Button small kind="line" label="To front" onPress={() => save([...all.filter((t) => t.ref !== now.ref), now])} />
          <Button small kind="line" icon="trash" label={now.ref.startsWith('pic:') ? 'Delete' : 'Take off'} onPress={take} />
        </View>
      ) : <Body tone="soft" size={14}>Drag anything to move it. Tap it to change its size.</Body>}
      <Group>
        <Row icon="camera" name="Add a picture" note="A photo or something you like. It stays on this device." end="plus" onPress={add} />
        <Row icon="copy" name="Save as an alternative" note="Keeps this board and these finishes to compare." end="plus" onPress={() => setNaming(`Option ${String.fromCharCode(65 + (options.length % 26))}`)} />
        {design.mood ? <Row icon="undo" name="Arrange it for me" note="Puts everything back in its first place." onPress={() => { setChosen(null); onChange({ mood: undefined }) }} /> : null}
      </Group>
      {off.length ? <Group title="Taken off the board">{off.map((f) => <Row key={f.ref} name={f.title} note={f.note} end="plus" onPress={() => onChange({ mood: { tiles: all, hidden: hidden.filter((h) => h !== f.ref) } })} />)}</Group> : null}
      {options.length ? (
        <View style={{ gap: 8 }}>
          <Text style={[styles.label, { paddingLeft: 4 }]}>Saved alternatives</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            {options.map((o) => (
              <Pressable key={o.id} accessibilityRole="button" accessibilityLabel={`Compare ${o.name}`} onPress={() => setComparing(o)} style={({ pressed }) => ({ width: '47%', gap: 6, opacity: pressed ? 0.8 : 1 })}>
                <View style={{ pointerEvents: 'none' }}><MoodView design={withOption(design, o)} /></View>
                <Text style={{ fontFamily: F.medium, fontSize: 14, color: C.ink }}>{o.name}{sameFinishes(design, o) ? ', on now' : ''}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}
      <Popup title="Save alternative" open={naming !== null} onClose={() => setNaming(null)}>
        <Field label="Name" value={naming ?? ''} onChangeText={setNaming} autoFocus selectTextOnFocus maxLength={40} returnKeyType="done" onSubmitEditing={keep} />
        <Button label="Save" disabled={!naming?.trim()} onPress={keep} />
      </Popup>
      <Popup title="Compare" open={comparing !== null} onClose={() => setComparing(null)}>
        {comparing ? (
          <>
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <Side title="Now" design={design} />
              <Side title={comparing.name} design={withOption(design, comparing)} />
            </View>
            <Button label={`Use ${comparing.name}`} disabled={sameFinishes(design, comparing)} onPress={() => use(comparing)} />
            <Button kind="line" label="Delete this alternative" onPress={() => { onChange({ options: options.filter((o) => o.id !== comparing.id) }); setComparing(null) }} />
          </>
        ) : null}
      </Popup>
    </>
  )
}

function Side({ title, design }: { title: string; design: Design }) {
  const picture = useMemo(() => { const s = { ...design, selected: null }; return cropped(spaceDrawing(s, bestTurn(s), 30, { rich: true }).shapes) }, [design])
  return (
    <View style={{ flex: 1, gap: 8 }}>
      <Text style={{ fontFamily: F.bold, fontSize: 14, color: C.ink }}>{title}</Text>
      <View style={{ height: 130, borderRadius: 14, padding: 6, backgroundColor: C.mist }}><DrawingView drawing={picture} label={`${title} in 3D`} /></View>
      <Body size={13}>{finishName(design.finish)}</Body>
      {strip(design.finish).map((s) => <View key={s.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><View style={{ width: 26, height: 26, borderRadius: 8, backgroundColor: s.color, borderWidth: 1, borderColor: C.line }} /><View style={{ flex: 1 }}><Body size={12}>{s.name}</Body></View></View>)}
      <MoodView design={design} />
    </View>
  )
}
