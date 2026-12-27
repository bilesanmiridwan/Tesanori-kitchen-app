import { useMemo, useRef, useState } from 'react'
import { View, type GestureResponderEvent } from 'react-native'
import { planDrawing, spaceDrawing, type Scene } from '../core/drawing'
import { dragItem, footprint, problem, type Item } from '../core/layout'
import { distanceToSegment, insideOutline, walls, type Point } from '../core/room'
import { DrawingView } from './DrawingView'

interface PlanProps {
  scene: Scene
  existing?: boolean
  onSelect?: (id: string | null) => void
  onSelectWall?: (index: number | null) => void
  onMove?: (item: Item) => void
}

/** Touch plan: tap a cabinet or wall to select it, drag a cabinet to move it. A move that does not fit springs back. */
export function PlanCanvas(props: PlanProps) {
  const [size, setSize] = useState({ width: 1, height: 1 })
  const [ghost, setGhost] = useState<Item | null>(null)
  const { scene } = props
  const live = useMemo<Scene>(() => (ghost ? { ...scene, items: scene.items.map((i) => (i.id === ghost.id ? ghost : i)), selected: ghost.id } : scene), [scene, ghost])
  const drawing = useMemo(() => planDrawing(live, { existing: props.existing }), [live, props.existing])

  const toRoom = (x: number, y: number): Point => {
    const { box } = drawing
    const scale = Math.min(size.width / box.width, size.height / box.height)
    return { x: box.x + (x - (size.width - box.width * scale) / 2) / scale, y: box.y + (y - (size.height - box.height * scale) / 2) / scale }
  }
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
    props.onSelectWall?.(wall && wall.d < 500 ? wall.w.index : null)
  }
  const move = (e: GestureResponderEvent) => {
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
    if (ghost && grab.current?.moved && !problem(scene.room, scene.market, ghost, scene.items)) props.onMove?.(ghost)
    grab.current = null
    setGhost(null)
  }
  const cancel = () => {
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

/** Drag sideways to walk around the room, up and down to raise or lower the eye. */
export function SpaceCanvas({ scene, view, onView }: { scene: Scene; view: { turn: number; tilt: number }; onView: (v: { turn: number; tilt: number }) => void }) {
  const from = useRef<{ view: typeof view; page: Point } | null>(null)
  const drawing = useMemo(() => spaceDrawing(scene, view.turn, view.tilt), [scene, view])
  return (
    <View
      testID="space"
      style={{ flex: 1, touchAction: 'none', userSelect: 'none', cursor: 'grab' } as object}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={(e) => {
        from.current = { view, page: { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY } }
      }}
      onResponderMove={(e) => {
        const start = from.current
        if (!start) return
        onView({
          turn: start.view.turn + (e.nativeEvent.pageX - start.page.x) * 0.45,
          tilt: Math.max(14, Math.min(80, start.view.tilt + (e.nativeEvent.pageY - start.page.y) * 0.25)),
        })
      }}
    >
      <DrawingView drawing={drawing} label="Kitchen in 3D" />
    </View>
  )
}
