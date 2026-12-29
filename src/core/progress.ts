import type { Design } from './layout'
import { choice, decor, DRAWERS, familyLabel, HINGES, liftsFor, SLOTS, slotsIn, type Slot } from './materials'

export type ChoiceKey = Slot | 'opening' | 'drawers' | 'hinges' | 'lift'
export interface Decision {
  key: ChoiceKey
  label: string
  name: string
  note: string
  /** Set for boards, which have a colour to show. */
  slot?: Slot
  /** The person has said yes to exactly this choice. Changing it anywhere makes it open again. */
  sure: boolean
}

/** Every material choice this kitchen needs. Fittings appear only when a cabinet uses them. */
export function decisions({ items, market, finish, sure = {} }: Design): Decision[] {
  const has = (...kinds: string[]) => items.some((i) => kinds.includes(i.kind))
  const row = (key: ChoiceKey, label: string, name: string, note: string, slot?: Slot): Decision => ({ key, label, name, note, slot, sure: sure[key] === choice(finish, key) })
  const drawer = DRAWERS.find((o) => o.key === finish.drawers)!
  const hinge = HINGES.find((o) => o.key === finish.hinges)!
  const lift = liftsFor(market).find((o) => o.key === finish.lift) ?? liftsFor(market)[0]!
  return [
    ...slotsIn(items).map((slot) => {
      const d = decor(finish[slot])
      return row(slot, SLOTS[slot], d.name, `Egger ${d.code} ${d.texture}, ${familyLabel(finish.made[slot]).toLowerCase()}`, slot)
    }),
    finish.opening === 'push' ? row('opening', 'How it opens', 'Push to open', 'Blum TIP-ON, no handles.') : row('opening', 'How it opens', 'Handles', 'We help you choose the handles.'),
    ...(has('drawers') ? [row('drawers', 'Drawers', `Blum ${drawer.name}`, drawer.note)] : []),
    // Push to open decides the hinge by itself.
    ...(finish.opening === 'handles' && has('base', 'sink', 'wall', 'larder', 'island') ? [row('hinges', 'Door hinges', `Blum ${hinge.name}`, hinge.note)] : []),
    ...(has('wall') ? [row('lift', 'Wall cabinet doors', lift.key === 'doors' ? lift.name : `Blum ${lift.name}`, lift.note)] : []),
  ]
}

export type StepKey = 'room' | 'cabinets' | 'materials' | 'quote'
export interface Step {
  key: StepKey
  label: string
  done: boolean
  /** What to do next, said on the button. */
  todo: string
}

/** The way from an empty room to a quote. */
export function steps(design: Design): Step[] {
  const all = decisions(design)
  const sure = all.filter((d) => d.sure).length
  return [
    { key: 'room', label: 'Room', done: design.room.source !== 'sample', todo: 'Enter your own wall lengths' },
    { key: 'cabinets', label: 'Cabinets', done: design.items.length > 0, todo: 'Add your cabinets' },
    { key: 'materials', label: 'Materials', done: sure === all.length, todo: `Confirm your materials, ${sure} of ${all.length}` },
    { key: 'quote', label: 'Quote', done: !!design.asked, todo: 'Ask for a quote' },
  ]
}
