import { useEffect, useEffectEvent, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react'
import { Platform, Pressable, Text, View, type GestureResponderEvent } from 'react-native'
import { catalogue } from '../core/catalog'
import { alignments } from '../core/align'
import { dims, direction, drag, drawWall, find, flip, grab, grabMiddle, nudge, nudgeStep, pickOnPlan, setDim, whyNot, type Choices, type Dim, type Grab, type Plan } from '../core/edit'
import { alignLines, arrow, guides, hit, joinMark, planDrawing, spaceDrawing, wallDrawing, wallMark, type Scene } from '../core/drawing'
import { carryItems } from '../core/layout'
import type { Paint } from '../core/assign'
import type { Finish, Slot } from '../core/materials'
import { backOf, joinedTo, moveWall, OPENING_NAMES, openingsOn, wallName, walls, type Point, type Room } from '../core/room'
import { formatLength, type Market } from '../core/units'
import { frame, orbit, pan, planLens, seenFace, spaceLens, START, wallLens, wheelZoom, zoomAt, type Box, type Camera } from '../core/view'
import type { Editor } from '../state/editor'
import { DrawingView } from './DrawingView'
import { Body, Button, C, Chip, F, IconButton, LengthField } from './kit'

export type Mode = 'plan' | 'space' | 'wall'
export interface Tapped {
  id?: string
  slot?: Slot
}
interface Props {
  editor: Editor
  finish: Finish
  /** Finishes being tried out. Shown in place of the saved ones, and nothing moves until they are used or dropped. */
  trial?: Paint | null
  mode: Mode
  /** The wall shown when `mode` is "wall". */
  wall?: number
  view?: { turn: number; tilt: number }
  onView?: (v: { turn: number; tilt: number }) => void
  onTap?: (tapped: Tapped | null) => void
  /** Shows what the scan found in the old kitchen. */
  existing?: boolean
  /** Given, the walls of the room can be dragged in and out on plan. */
  onResize?: (room: Room) => void
  /** Choices for what was tapped. They sit low, over the floor, so the kitchen stays in view. */
  dock?: ReactNode
}

/** A fingertip covers about this many points, whatever the size of the room. */
const TIP = 26
const STILL = { turn: 35, tilt: 32 }

type Gesture =
  | { kind: 'thing'; held: Grab }
  | { kind: 'wall'; from: Point }
  | { kind: 'turn'; view: { turn: number; tilt: number } }
  | { kind: 'pan'; camera: Camera }
  | { kind: 'push'; wall: number; box: Box; scale: number }
  | { kind: 'pinch'; gap: number; middle: Point }

/**
 * The drawing people work on: plan, 3D or one wall. Tap to select, drag what is selected, type its distances.
 * All three read and change the same room, through a lens that maps the picture to real millimetres.
 */
export function Viewport({ editor, finish: kept, trial, mode, wall = 0, view = STILL, onView, onTap, existing, onResize, dock }: Props) {
  const { market, draft, saved } = editor
  const finish = trial?.finish ?? kept
  const [size, setSize] = useState({ width: 1, height: 1 })
  const [cameras, setCameras] = useState<Partial<Record<Mode, Camera>>>({})
  const [live, setLive] = useState<{ plan: Plan; id: string } | null>(null)
  const [pushed, setPushed] = useState<{ room: Room; box: Box } | null>(null)
  const [editing, setEditing] = useState<string | null>(null)
  const [measured, setMeasured] = useState<{ id: string; choices: Choices }>({ id: '', choices: {} })
  const surface = useRef<ComponentRef<typeof View>>(null)
  const press = useRef<{ page: Point; at: Point; moved: boolean; gesture: Gesture | null } | null>(null)

  const camera = cameras[mode] ?? START
  const setCamera = (change: (c: Camera) => Camera) => setCameras((all) => ({ ...all, [mode]: change(all[mode] ?? START) }))
  const plan = useMemo<Plan>(() => (pushed ? { room: pushed.room, items: carryItems(saved.items, saved.room, pushed.room) } : trial ? { room: saved.room, items: trial.items } : (live?.plan ?? draft?.plan ?? saved)), [pushed, live, draft, saved, trial])
  const active = draft ? (find(draft.plan, draft.id) ? draft.id : null) : editor.selected
  const wrong = useMemo(() => active !== null && whyNot(plan, market, active) !== null, [active, plan, market])
  const scene = useMemo<Scene>(() => ({ ...plan, market, finish, selected: active, wrong }), [plan, market, finish, active, wrong])
  const face = walls(plan.room)[wall] ?? walls(plan.room)[0]!
  const lens = useMemo(() => (mode === 'plan' ? planLens : mode === 'wall' ? wallLens(face) : spaceLens(view.turn, view.tilt)), [mode, face, view])
  const picture = useMemo(() => {
    const next = mode === 'plan' ? planDrawing(scene, { existing, sheet: 'green' }) : mode === 'wall' ? wallDrawing(scene, face.index, { sheet: 'green' }) : spaceDrawing(scene, view.turn, view.tilt)
    return pushed ? { ...next, box: pushed.box } : next
  }, [scene, mode, existing, face, view, pushed])
  const shot = useMemo(() => frame(picture.box, size, camera), [picture.box, size, camera])
  const choices = measured.id === active ? measured.choices : undefined
  const measures = useMemo(() => (active && !pushed && !trial ? dims(plan, market, active, lens, choices) : []), [active, pushed, trial, plan, market, lens, choices])
  // Shown while something is being placed or dragged, not all the time.
  const moving = !!draft || !!live
  const lined = useMemo(() => (moving && active && !wrong ? alignments(plan, market, active) : []), [moving, active, wrong, plan, market])
  const linedText = lined.slice(0, 3).map((l) => l.text).join(' · ')
  const drawing = useMemo(() => {
    const px = 1 / shot.scale
    const it = draft?.what === 'wall' ? find(plan, draft.id) : null
    const p = it?.type === 'partition' ? it.partition : null
    const ends = p ? (['a', 'b'] as const).flatMap((end) => { const wall = joinedTo(plan.room, p, end); return wall ? [{ wall, at: p[end] }] : [] }) : []
    return { shapes: [...picture.shapes, ...ends.flatMap((e) => wallMark(e.wall, lens, px)), ...alignLines(lined, lens, px), ...guides(measures, lens, px), ...(p ? arrow(p.a, p.b, lens, px) : []), ...ends.map((e) => joinMark(e.at, lens, px))], box: shot.box }
  }, [picture, measures, lined, lens, shot, draft, plan])

  const floorAt = (screen: Point) => lens.onFloor(shot.toPicture(screen))
  const under = (screen: Point) => {
    const q = shot.toPicture(screen)
    if (mode !== 'plan') return hit(picture, q)
    const id = pickOnPlan(plan, market, q, Math.min(60, 14 / shot.scale), TIP / shot.scale, active)
    return id ? { id } : null
  }
  /** Shows a wall being drawn between two spots on the floor. */
  const stretch = (from: Point, to: Point) => {
    const drawn = drawWall(saved, market, from, to)
    editor.setDraft({ plan: drawn.plan, id: drawn.id, what: 'wall', line: [drawn.a, drawn.b] })
  }
  const preview = (next: Plan) => {
    if (!draft) return
    const it = find(next, draft.id)
    editor.setDraft({ ...draft, plan: next, line: it?.type === 'partition' ? [it.partition.a, it.partition.b] : draft.line })
  }

  const begin = (screen: Point): Gesture | null => {
    const q = shot.toPicture(screen)
    if (trial) return mode === 'space' ? { kind: 'turn', view } : camera.zoom > 1 ? { kind: 'pan', camera } : null
    if (draft?.what === 'wall') {
      // Near an end of the wall just drawn, carry on from there. Anywhere else starts again.
      const end = draft.line?.findIndex((p) => {
        const s = shot.toScreen(lens.project(p, 0))
        return Math.hypot(s.x - screen.x, s.y - screen.y) < TIP
      }) ?? -1
      return { kind: 'wall', from: end >= 0 ? draft.line![1 - end]! : floorAt(screen) }
    }
    if (draft) {
      const on = under(screen)?.id === draft.id
      if (!on && mode === 'space') return { kind: 'turn', view }
      const held = (on ? grab : grabMiddle)(plan, market, draft.id, lens, q)
      if (held && !on) preview(drag(held, market, lens, q, true))
      return held && { kind: 'thing', held }
    }
    const found = under(screen)
    if (mode === 'plan') {
      editor.select(found?.id ?? null)
      const it = find(plan, found?.id ?? null)
      if (it?.type === 'side') return onResize ? { kind: 'push', wall: it.wall.index, box: picture.box, scale: shot.scale } : null
      const held = it && grab(plan, market, found!.id!, lens, q)
      return held ? { kind: 'thing', held } : camera.zoom > 1 ? { kind: 'pan', camera } : null
    }
    // In 3D only what is already selected moves. Anything else turns the view, as before.
    const held = found?.id && found.id === editor.selected && found.slot !== 'splashback' ? grab(plan, market, found.id, lens, q) : null
    return held ? { kind: 'thing', held } : mode === 'space' ? { kind: 'turn', view } : camera.zoom > 1 ? { kind: 'pan', camera } : null
  }
  const carry = (gesture: Gesture, screen: Point, by: Point) => {
    if (gesture.kind === 'thing') {
      const next = drag(gesture.held, market, lens, shot.toPicture(screen), !!draft)
      if (draft) preview(next)
      else setLive({ plan: next, id: gesture.held.id })
    } else if (gesture.kind === 'wall') stretch(gesture.from, floorAt(screen))
    else if (gesture.kind === 'turn') onView?.(orbit(saved.room, view, { turn: gesture.view.turn + by.x * 0.45, tilt: gesture.view.tilt + by.y * 0.25 }))
    else if (gesture.kind === 'pan') setCamera(() => pan(gesture.camera, picture.box, size, by))
    else if (gesture.kind === 'push') {
      const n = walls(saved.room)[gesture.wall]!.n
      const out = -(by.x * n.x + by.y * n.y) / gesture.scale
      const room = moveWall(saved.room, gesture.wall, out, market === 'US' ? 25.4 : 50)
      if (!room) return
      // The plan's corner can move while dragging. Shifting the frame with it keeps the rest of the room still.
      const dx = (room.origin?.x ?? 0) - (saved.room.origin?.x ?? 0)
      const dy = (room.origin?.y ?? 0) - (saved.room.origin?.y ?? 0)
      setPushed({ room, box: { ...gesture.box, x: gesture.box.x - dx, y: gesture.box.y - dy } })
    }
  }
  const drop = () => {
    const was = press.current
    press.current = null
    if (pushed) onResize?.(pushed.room)
    setPushed(null)
    if (live) {
      const reason = whyNot(live.plan, market, live.id)
      if (reason) editor.setMessage(`${reason} It went back to where it was.`)
      else editor.commit(live.plan)
    }
    setLive(null)
    if (!was || was.moved || was.gesture?.kind === 'pinch' || mode === 'plan' || trial) return
    if (!draft) onTap?.(under(was.at))
    else if (was.gesture?.kind === 'turn') {
      const held = grabMiddle(plan, market, draft.id, lens, shot.toPicture(was.at))
      if (held) preview(drag(held, market, lens, shot.toPicture(was.at), true))
    }
  }
  const pinch = (e: GestureResponderEvent, was: NonNullable<typeof press.current>) => {
    const [a, b] = e.nativeEvent.touches as unknown as [{ pageX: number; pageY: number }, { pageX: number; pageY: number }]
    const corner = { x: was.page.x - was.at.x, y: was.page.y - was.at.y }
    const middle = { x: (a.pageX + b.pageX) / 2 - corner.x, y: (a.pageY + b.pageY) / 2 - corner.y }
    const gap = Math.max(1, Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY))
    if (was.gesture?.kind === 'pinch') {
      const last = was.gesture
      setCamera((c) => zoomAt(pan(c, picture.box, size, { x: middle.x - last.middle.x, y: middle.y - last.middle.y }), picture.box, size, middle, gap / last.gap))
    } else {
      setLive(null)
      setPushed(null)
    }
    was.moved = true
    was.gesture = { kind: 'pinch', gap, middle }
  }

  const onKey = useEffectEvent((e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null
    if (e.ctrlKey || e.metaKey || e.altKey || target?.closest?.('input, textarea, select, [contenteditable="true"], [role="dialog"], [aria-modal="true"]')) return
    if (trial) return
    if (e.key === 'Escape') {
      if (draft) editor.cancel()
      else editor.select(null)
      return
    }
    if (e.key === 'Enter' && draft && (!target || target === document.body)) {
      e.preventDefault()
      editor.confirm()
      return
    }
    const key = ({ ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' } as const)[e.key as 'ArrowLeft']
    if (!key || !active) return
    e.preventDefault()
    const next = nudge(plan, market, active, lens, key, nudgeStep(market, e.shiftKey))
    if (draft) return preview(next)
    const reason = whyNot(next, market, active)
    if (reason) editor.setMessage(reason)
    else editor.commit(next, `nudge ${active}`)
  })
  const onWheel = useEffectEvent((e: WheelEvent, node: HTMLElement) => {
    e.preventDefault()
    const edge = node.getBoundingClientRect()
    // A mouse wheel can report lines instead of pixels.
    const factor = wheelZoom(e.deltaY * (e.deltaMode === 1 ? 33 : 1))
    setCamera((c) => zoomAt(c, picture.box, size, { x: e.clientX - edge.left, y: e.clientY - edge.top }, factor))
  })
  const middle = useRef<{ x: number; y: number; view: typeof view; camera: Camera } | null>(null)
  const onMiddle = useEffectEvent((type: 'down' | 'move' | 'up', e: MouseEvent) => {
    if (type === 'down') {
      if (e.button !== 1) return
      // Stops the browser's own scrolling on the middle button.
      e.preventDefault()
      middle.current = { x: e.clientX, y: e.clientY, view, camera }
    } else if (type === 'up') {
      if (e.button === 1) middle.current = null
    } else if (middle.current) {
      const by = { x: e.clientX - middle.current.x, y: e.clientY - middle.current.y }
      carry(mode === 'space' ? { kind: 'turn', view: middle.current.view } : { kind: 'pan', camera: middle.current.camera }, by, by)
    }
  })
  useEffect(() => {
    if (Platform.OS !== 'web') return
    const node = surface.current as unknown as HTMLElement | null
    if (!node) return
    const wheel = (e: WheelEvent) => onWheel(e, node)
    const down = (e: MouseEvent) => onMiddle('down', e)
    const move = (e: MouseEvent) => onMiddle('move', e)
    const up = (e: MouseEvent) => onMiddle('up', e)
    const key = (e: KeyboardEvent) => onKey(e)
    node.addEventListener('wheel', wheel, { passive: false })
    node.addEventListener('mousedown', down)
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', up)
    window.addEventListener('keydown', key)
    return () => {
      node.removeEventListener('wheel', wheel)
      node.removeEventListener('mousedown', down)
      window.removeEventListener('mousemove', move)
      window.removeEventListener('mouseup', up)
      window.removeEventListener('keydown', key)
    }
  }, [])
  // Enter should place the preview, not press the button that started it.
  const drafting = draft !== null
  useEffect(() => {
    if (Platform.OS === 'web' && drafting) (document.activeElement as HTMLElement | null)?.blur()
  }, [drafting])

  const chips = placeChips(measures, (d) => {
    const [ref, thing] = [d.from, d.to].map((p) => shot.toScreen(lens.project(p, d.z))) as [Point, Point]
    const long = Math.hypot(ref.x - thing.x, ref.y - thing.y)
    if (long < 1 || d.key === 'length') return { x: (ref.x + thing.x) / 2, y: (ref.y + thing.y) / 2 }
    // Half way, or further out when the chip would cover the thing and leave nothing to hold.
    const way = { x: (ref.x - thing.x) / long, y: (ref.y - thing.y) / long }
    const clear = Math.min(CHIP.width / 2 / Math.max(0.01, Math.abs(way.x)), CHIP.height / 2 / Math.max(0.01, Math.abs(way.y))) + 4
    const out = Math.max(long / 2, clear)
    return { x: thing.x + way.x * out, y: thing.y + way.y * out }
  }, size)
  const open = chips.find((c) => c.dim.key === editing && c.dim.editable)
  const choose = (change: Choices[string]) => open && active && setMeasured({ id: active, choices: { ...choices, [open.dim.key]: { ...choices?.[open.dim.key], ...change } } })
  const it = find(plan, active)
  const door = it?.type === 'opening' && it.opening.kind === 'door' ? openingsOn(plan.room, seenFace(plan.room, lens, it.opening.wall).index).find((o) => o.id === it.opening.id) : undefined
  // A door between two parts of the room has no inside or outside, so its buttons do not claim one.
  const between = !!door && !!walls(plan.room)[door.wall]?.partition
  const turn = (what: 'hinge' | 'swing') => {
    const next = { ...plan, room: flip(plan.room, active!, what) }
    if (draft) preview(next)
    else editor.commit(next)
  }
  return (
    <View style={{ flex: 1 }} onLayout={(e) => setSize(e.nativeEvent.layout)}>
      <View
        ref={surface}
        testID={mode}
        style={{ flex: 1, touchAction: 'none', userSelect: 'none', cursor: draft?.what === 'wall' ? 'crosshair' : mode === 'space' ? 'grab' : 'default' } as object}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={({ nativeEvent: e }) => {
          setEditing(null)
          const at = { x: e.locationX, y: e.locationY }
          press.current = { page: { x: e.pageX, y: e.pageY }, at, moved: false, gesture: begin(at) }
        }}
        onResponderMove={(e) => {
          const was = press.current
          if (!was) return
          if ((e.nativeEvent.touches?.length ?? 0) > 1) return pinch(e, was)
          if (was.gesture?.kind === 'pinch') return
          const by = { x: e.nativeEvent.pageX - was.page.x, y: e.nativeEvent.pageY - was.page.y }
          if (!was.moved && Math.hypot(by.x, by.y) < 6) return
          if (!was.moved && was.gesture?.kind === 'turn' && !draft && !trial) onTap?.(null)
          was.moved = true
          if (was.gesture) carry(was.gesture, { x: was.at.x + by.x, y: was.at.y + by.y }, by)
        }}
        onResponderRelease={drop}
        onResponderTerminate={() => { press.current = null; setLive(null); setPushed(null) }}
      >
        <DrawingView drawing={drawing} label={{ plan: 'Kitchen floor plan', space: 'Kitchen in 3D', wall: 'Wall seen from the front' }[mode]} />
      </View>

      {chips.map(({ dim, x, y }) => (dim === open?.dim ? null : <DimChip key={dim.key} dim={dim} x={x} y={y} market={market} onPress={() => setEditing(dim.key)} />))}
      {open ? (
        <View key={`${active} ${open.dim.key}`} style={{ position: 'absolute', width: PANEL, left: Math.max(6, Math.min(size.width - PANEL - 6, open.x - PANEL / 2)), top: Math.max(6, Math.min(size.height - (open.dim.options ? 290 : 140), open.y - 40)), zIndex: 2, padding: 12, borderRadius: 18, backgroundColor: C.paper }}>
          <LengthField
            autoFocus allowZero label={open.dim.key === 'length' ? 'Wall length' : `${open.dim.centre ? 'Middle' : 'Distance'} from: ${open.dim.ref}`} value={open.dim.size} market={market}
            onDone={() => setEditing(null)}
            onChange={(mm) => {
              const next = setDim(plan, market, active!, lens, open.dim.key, mm, choices)
              if (typeof next === 'string') return next
              if (draft) preview(next)
              else editor.commit(next)
              return null
            }}
          />
          {open.dim.options ? (
            <View style={{ gap: 8, marginTop: 10 }}>
              <View accessibilityRole="radiogroup" accessibilityLabel="Measure from" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {open.dim.options.map((o) => <Chip key={o.key} label={o.name.replace(/^(Left end|Right end|Middle) of .*/, '$1')} on={o.key === open.dim.chosen} onPress={() => choose({ ref: o.key })} />)}
              </View>
              <View accessibilityRole="radiogroup" accessibilityLabel="Measure to" style={{ flexDirection: 'row', gap: 6 }}>
                <Chip label="To its edge" on={!open.dim.centre} onPress={() => choose({ centre: false })} />
                <Chip label="To its middle" on={!!open.dim.centre} onPress={() => choose({ centre: true })} />
              </View>
            </View>
          ) : null}
        </View>
      ) : null}

      {camera.zoom !== 1 ? <View style={{ position: 'absolute', right: 4, top: 4 }}><IconButton light icon="fit" label="Fit the room" onPress={() => setCamera(() => START)} /></View> : null}
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center', gap: 8, pointerEvents: 'box-none' }}>
        {door ? (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Flip label={between ? 'Flip hinge' : `Hinge ${door.hinge ?? 'left'}`} hint="Moves the hinges to the other side" onPress={() => turn('hinge')} />
            <Flip label={between ? 'Flip swing' : door.swing === 'out' ? 'Opens outwards' : 'Opens inwards'} hint="Makes it open the other way" onPress={() => turn('swing')} />
          </View>
        ) : null}
        {live && linedText ? <View testID="lined" style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18, backgroundColor: C.paper, pointerEvents: 'none' }}><Body size={13}>{linedText}</Body></View> : null}
        {draft ? <PlaceBar editor={editor} lined={linedText} /> : dock}
      </View>
    </View>
  )
}

const PANEL = 270
const CHIP = { width: 92, height: 42 }
/** Puts each distance beside its line, moved apart where they would cover each other. */
function placeChips(list: Dim[], spot: (d: Dim) => Point, size: { width: number; height: number }) {
  const out: { dim: Dim; x: number; y: number }[] = []
  for (const dim of list) {
    const p = spot(dim)
    const x = Math.max(CHIP.width / 2 + 2, Math.min(size.width - CHIP.width / 2 - 2, p.x))
    let y = Math.max(CHIP.height / 2 + 2, Math.min(size.height - CHIP.height / 2 - 2, p.y))
    const covers = () => out.find((o) => Math.abs(o.x - x) < CHIP.width + 2 && Math.abs(o.y - y) < CHIP.height + 2)
    for (let other = covers(), n = 0; other && n < 4; other = covers(), n++) y = other.y + (y >= other.y && other.y + CHIP.height * 1.6 < size.height ? 1 : -1) * (CHIP.height + 4)
    out.push({ dim, x, y })
  }
  return out
}

/** One distance on the drawing: what it is measured from, and how far. Tap to type an exact value. */
function DimChip({ dim, x, y, market, onPress }: { dim: Dim; x: number; y: number; market: Market; onPress: () => void }) {
  const place = { position: 'absolute', left: x - CHIP.width / 2, top: y - CHIP.height / 2, ...CHIP, borderRadius: 12, alignItems: 'center', justifyContent: 'center' } as const
  const words = (
    <>
      <Text numberOfLines={1} style={{ fontFamily: F.medium, fontSize: 10.5, lineHeight: 14, color: dim.editable ? C.soft : C.sage, maxWidth: CHIP.width - 8 }}>{dim.ref.replace(/ of Wall.*/, '')}{dim.centre ? ' to middle' : ''}</Text>
      <Text numberOfLines={1} style={{ fontFamily: F.bold, fontSize: 14, lineHeight: 18, color: dim.editable ? C.ink : C.paper }}>{formatLength(dim.size, market)}</Text>
    </>
  )
  const label = dim.key === 'length' ? `Wall length, ${formatLength(dim.size, market)}` : `${formatLength(dim.size, market)} from ${dim.ref}`
  if (!dim.editable) return <View accessible accessibilityLabel={label} style={[place, { backgroundColor: C.forest, pointerEvents: 'none' }]}>{words}</View>
  return <Pressable testID={`dim-${dim.key}`} accessibilityRole="button" accessibilityLabel={label} accessibilityHint="Type an exact distance" onPress={onPress} style={({ pressed }) => [place, { backgroundColor: C.paper, borderWidth: 1.5, borderColor: C.peach, opacity: pressed ? 0.8 : 1 }]}>{words}</Pressable>
}

function Flip({ label, hint, onPress }: { label: string; hint: string; onPress: () => void }) {
  return <Button small icon="swap" kind="line" label={label} hint={hint} onPress={onPress} />
}

/** Says what is being placed and where, with the two ways out. */
function PlaceBar({ editor: { draft, reason, market, confirm, cancel }, lined }: { editor: Editor; lined: string }) {
  if (!draft) return null
  const { room } = draft.plan
  const it = find(draft.plan, draft.id)
  let note = lined
  let text = 'Press and drag on the floor to draw a wall.'
  if (it?.type === 'partition') {
    const joins = [...new Set((['a', 'b'] as const).flatMap((end) => joinedTo(room, it.partition, end) ?? []).map((w) => wallName(w.index, room)))]
    text = `${formatLength(it.wall.length, market)} wall, ${direction(room, it.partition)}`
    note = `${joins.length ? `Joins ${joins.join(' and ')}` : 'Standing free'}, ${formatLength(it.wall.thickness, market)} thick`
  } else if (draft.line) text = 'Keep dragging to make the wall longer.'
  if (it?.type === 'opening') text = `${OPENING_NAMES[it.opening.kind]} on ${wallName(it.opening.wall, room)}`
  if (it?.type === 'item') text = `${catalogue(market)[it.item.kind].name}${it.item.wall === null ? '' : ` on ${wallName(it.item.wall, room)}`}`
  return (
    <View testID="place" style={{ width: '100%', maxWidth: 460, flexDirection: 'row', alignItems: 'center', gap: 8, padding: 8, paddingLeft: 16, borderRadius: 26, backgroundColor: C.paper }}>
      <View accessibilityLiveRegion="polite" style={{ flex: 1 }}>
        <Text style={{ fontFamily: F.bold, fontSize: 14, lineHeight: 19, color: C.ink }}>{text}</Text>
        {it && reason ? <Body size={12.5} tone="clay">{reason}</Body> : it && note ? <Body size={12.5} tone="soft">{note}</Body> : null}
      </View>
      <Button small kind="line" label="Cancel" onPress={cancel} />
      <Button small label="Place" disabled={reason !== null} onPress={confirm} />
    </View>
  )
}

/** True when `index` is either face of the wall. */
export const sameWall = (room: Room, index: number, other: number) => index === other || backOf(room, index) === other
