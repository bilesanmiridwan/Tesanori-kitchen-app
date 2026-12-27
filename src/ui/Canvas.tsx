import { useMemo, useRef, useState, type ReactNode } from 'react'
import { View, type GestureResponderEvent } from 'react-native'
import { hit, planDrawing, spaceDrawing, wallDrawing, type Drawing, type Scene } from '../core/drawing'
import { carryItems, dragItem, footprint, problem, type Item } from '../core/layout'
import type { Slot } from '../core/materials'
import { distanceToSegment, insideOutline, moveWall, walls, type Point, type Room } from '../core/room'
import { DrawingView } from './DrawingView'

interface PlanProps {
  scene: Scene
  existing?: boolean
  onSelect?: (id: string | null) => void
  onSelectWall?: (index: number | null) => void
  onMove?: (item: Item) => void
  /** Given, walls can be dragged in and out. */
  onResize?: (room: Room) => void
}

/** Touch plan: tap a cabinet or wall to select it, drag it to move it. A move that does not fit springs back. */
export function PlanCanvas(props: PlanProps) {
  const [size, setSize] = useState({ width: 1, height: 1 })
  const [ghost, setGhost] = useState<Item | null>(null)
  const [pushed, setPushed] = useState<{ room: Room; box: Drawing['box'] } | null>(null)
  const { scene } = props
  const live = useMemo<Scene>(() => (pushed ? { ...scene, room: pushed.room, items: carryItems(scene.items, scene.room, pushed.room) } : ghost ? { ...scene, items: scene.items.map((i) => (i.id === ghost.id ? ghost : i)), selected: ghost.id } : scene), [scene, ghost, pushed])
  const drawing = useMemo(() => {
    const next = planDrawing(live, { existing: props.existing, sheet: 'green' })
    return pushed ? { ...next, box: pushed.box } : next
  }, [live, props.existing, pushed])

  const toRoom = (x: number, y: number): Point => {
    const { box } = drawing
    const scale = Math.min(size.width / box.width, size.height / box.height)
    return { x: box.x + (x - (size.width - box.width * scale) / 2) / scale, y: box.y + (y - (size.height - box.height * scale) / 2) / scale }
  }
  const push = useRef<{ wall: number; page: Point; box: Drawing['box']; scale: number } | null>(null)
  const grab = useRef<{ item: Item; start: Point; hold: Point; page: Point; moved: boolean } | null>(null)

  const press = (e: GestureResponderEvent) => {
    const at = toRoom(e.nativeEvent.locationX, e.nativeEvent.locationY)
    const { room, items, market } = scene
    const hits = items.filter((i) => insideOutline(footprint(room, market, i).corners, at, 60))
    // The selected item wins, then lower cabinets, which cover more of the plan.
    const hit = hits.find((i) => i.id === scene.selected) ?? hits.find((i) => i.kind !== 'wall' && i.kind !== 'hood') ?? hits[0]
    if (hit && props.onSelect) {
      props.onSelect(hit.id)
      props.onSelectWall?.(null)
      const c = footprint(room, market, hit).centre
      grab.current = { item: hit, start: at, hold: { x: c.x - at.x, y: c.y - at.y }, page: { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY }, moved: false }
      return
    }
    props.onSelect?.(null)
    const wall = walls(room).filter((w) => !w.open).map((w) => ({ w, d: distanceToSegment(at, w.a, w.b) })).sort((a, b) => a.d - b.d)[0]
    const { box } = drawing
    const scale = Math.min(size.width / box.width, size.height / box.height)
    // A fingertip covers about 26 points, whatever the size of the room.
    const near = wall && wall.d * scale < 26 ? wall.w.index : null
    props.onSelectWall?.(near)
    if (near !== null && props.onResize) push.current = { wall: near, page: { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY }, box, scale }
  }
  const move = (e: GestureResponderEvent) => {
    const pushing = push.current
    if (pushing) {
      const n = walls(scene.room)[pushing.wall]!.n
      const out = -((e.nativeEvent.pageX - pushing.page.x) * n.x + (e.nativeEvent.pageY - pushing.page.y) * n.y) / pushing.scale
      const room = Math.abs(out) * pushing.scale < 6 ? null : moveWall(scene.room, pushing.wall, out, scene.market === 'US' ? 25.4 : 50)
      if (!room) return
      // The plan's corner can move while dragging. Shifting the frame with it keeps the rest of the room still.
      const dx = (room.origin?.x ?? 0) - (scene.room.origin?.x ?? 0)
      const dy = (room.origin?.y ?? 0) - (scene.room.origin?.y ?? 0)
      setPushed({ room, box: { ...pushing.box, x: pushing.box.x - dx, y: pushing.box.y - dy } })
      return
    }
    const held = grab.current
    if (!held || !props.onMove) return
    const dx = e.nativeEvent.pageX - held.page.x
    const dy = e.nativeEvent.pageY - held.page.y
    if (!held.moved && Math.hypot(dx, dy) < 6) return
    held.moved = true
    const a = toRoom(0, 0)
    const b = toRoom(dx, dy)
    const to = { x: held.start.x + b.x - a.x + held.hold.x, y: held.start.y + b.y - a.y + held.hold.y }
    setGhost(dragItem(scene.room, scene.market, scene.items, held.item, to))
  }
  const release = () => {
    if (pushed) props.onResize?.(pushed.room)
    push.current = null
    setPushed(null)
    if (ghost && grab.current?.moved && !problem(scene.room, scene.market, ghost, scene.items)) props.onMove?.(ghost)
    grab.current = null
    setGhost(null)
  }
  const cancel = () => {
    push.current = null
    setPushed(null)
    grab.current = null
    setGhost(null)
  }
  return (
    <View
      testID="plan"
      style={{ flex: 1, touchAction: 'none', userSelect: 'none' } as object}
      onLayout={(e) => setSize(e.nativeEvent.layout)}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={press}
      onResponderMove={move}
      onResponderRelease={release}
      onResponderTerminate={cancel}
    >
      <DrawingView drawing={drawing} label="Kitchen floor plan" />
    </View>
  )
}

/** One wall seen straight on. Tap a cabinet, worktop or splashback to change it. */
export function WallCanvas({ scene, wall, onTap, dock }: { scene: Scene; wall: number; onTap: (tapped: Tapped | null) => void; dock?: ReactNode }) {
  const [size, setSize] = useState({ width: 1, height: 1 })
  const drawing = useMemo(() => wallDrawing(scene, wall, { sheet: 'green' }), [scene, wall])
  const { box } = drawing
  const scale = Math.min(size.width / box.width, size.height / box.height)
  return (
    <View style={{ flex: 1 }} onLayout={(e) => setSize(e.nativeEvent.layout)}>
      <View
        testID="wall"
        style={{ flex: 1, userSelect: 'none' } as object}
        onStartShouldSetResponder={() => true}
        onResponderRelease={({ nativeEvent: e }) => onTap(hit(drawing, { x: box.x + (e.locationX - (size.width - box.width * scale) / 2) / scale, y: box.y + (e.locationY - (size.height - box.height * scale) / 2) / scale }))}
      >
        <DrawingView drawing={drawing} label="Wall seen from the front" />
      </View>
      {dock ? <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center', pointerEvents: 'box-none' }}>{dock}</View> : null}
    </View>
  )
}

export interface Tapped {
  id?: string
  slot?: Slot
}
interface SpaceProps {
  scene: Scene
  view: { turn: number; tilt: number }
  onView: (v: { turn: number; tilt: number }) => void
  onTap?: (tapped: Tapped | null) => void
  /** Choices for what was tapped. They sit low, over the floor, so the kitchen stays in view. */
  dock?: ReactNode
}

/** Drag to walk around the room or raise the eye. Tap a cabinet, worktop or splashback to change it. */
export function SpaceCanvas({ scene, view, onView, onTap, dock }: SpaceProps) {
  const from = useRef<{ view: typeof view; page: Point; at: Point; moved: boolean } | null>(null)
  const [size, setSize] = useState({ width: 1, height: 1 })
  const drawing = useMemo(() => spaceDrawing(scene, view.turn, view.tilt), [scene, view])
  const { box } = drawing
  const scale = Math.min(size.width / box.width, size.height / box.height)
  const left = (size.width - box.width * scale) / 2
  const top = (size.height - box.height * scale) / 2
  return (
    <View style={{ flex: 1 }} onLayout={(e) => setSize(e.nativeEvent.layout)}>
      <View
        testID="space"
        style={{ flex: 1, touchAction: 'none', userSelect: 'none', cursor: 'grab' } as object}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={(e) => {
          const { pageX, pageY, locationX, locationY } = e.nativeEvent
          from.current = { view, page: { x: pageX, y: pageY }, at: { x: locationX, y: locationY }, moved: false }
        }}
        onResponderMove={(e) => {
          const start = from.current
          if (!start) return
          const dx = e.nativeEvent.pageX - start.page.x
          const dy = e.nativeEvent.pageY - start.page.y
          if (!start.moved && Math.hypot(dx, dy) < 6) return
          if (!start.moved) onTap?.(null)
          start.moved = true
          onView({ turn: start.view.turn + dx * 0.45, tilt: Math.max(14, Math.min(80, start.view.tilt + dy * 0.25)) })
        }}
        onResponderRelease={() => {
          const start = from.current
          from.current = null
          if (!start || start.moved || !onTap) return
          onTap(hit(drawing, { x: box.x + (start.at.x - left) / scale, y: box.y + (start.at.y - top) / scale }))
        }}
        onResponderTerminate={() => { from.current = null }}
      >
        <DrawingView drawing={drawing} label="Kitchen in 3D" />
      </View>
      {dock ? <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center', pointerEvents: 'box-none' }}>{dock}</View> : null}
    </View>
  )
}
