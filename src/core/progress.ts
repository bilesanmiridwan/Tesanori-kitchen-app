import { inZone, ownGroups, whereIs } from './assign'
import { applicationOf, fitting } from './hardware'
import type { Design } from './layout'
import { CATEGORIES, choice, DRAWERS, HINGES, isPart, liftsFor, PARTS, SLOTS, slotsIn, valueLabel, type ChoiceKey, type Slot } from './materials'

export type { ChoiceKey }
export interface Decision {
  key: ChoiceKey
  label: string
  name: string
  note: string
  /** Set for boards, which have a colour to show. */
  slot?: Slot
  color?: string
  /** The person has said yes to exactly this choice. Changing it anywhere makes it open again. */
  sure: boolean
}

/** Every material choice this kitchen needs. Fittings appear only when a cabinet uses them. */
export function decisions(design: Design): Decision[] {
  const { items, market, finish, sure = {} } = design
  const has = (...kinds: string[]) => items.some((i) => kinds.includes(i.kind))
  const row = (key: ChoiceKey, label: string, name: string, note: string, more: Pick<Decision, 'slot' | 'color'> = {}): Decision => ({ key, label, name, note, ...more, sure: sure[key] === choice(finish, key) })
  const drawer = DRAWERS.find((o) => o.key === finish.drawers)!
  const hinge = HINGES.find((o) => o.key === finish.hinges)!
  const lift = liftsFor(market).find((o) => o.key === finish.lift) ?? liftsFor(market)[0]!
  const app = (kind: 'drawers' | 'hinges' | 'lift', note: string) => (fitting(finish, kind) ? `${note} ${applicationOf(finish, kind)!.name}.` : note)
  // A zone whose cabinets all have their own finish no longer uses the shared one.
  const zones = slotsIn(items).filter((slot) => { const { all, plain } = inZone(market, items, slot); return !all.length || plain.length })
  return [
    ...zones.map((slot) => {
      const { name, note, color } = valueLabel(finish, slot === 'worktop' || slot === 'splashback' ? slot : 'front', choice(finish, slot))
      return row(slot, SLOTS[slot], name, note, { slot, color })
    }),
    ...ownGroups(market, items).map((g) => {
      const { name, note, color } = valueLabel(finish, g.part, g.value)
      return row(g.key, `${g.part === 'front' ? SLOTS[g.slot as Slot] : PARTS[g.part]}, ${g.items.length} on ${g.items.length === 1 ? 'its' : 'their'} own`, name, `${note}. ${whereIs(design, g.items)}`, { color })
    }),
    finish.opening === 'push' ? row('opening', 'How it opens', 'Push to open', 'Blum TIP-ON, no handles.')
      : finish.pull ? row('opening', 'Handles', valueLabel(finish, 'pull', finish.pull).name, valueLabel(finish, 'pull', finish.pull).note, { color: valueLabel(finish, 'pull', finish.pull).color })
        : row('opening', 'How it opens', 'Handles', 'We help you choose the handles.'),
    ...(has('drawers') ? [row('drawers', 'Drawers', `Blum ${drawer.name}`, app('drawers', drawer.note))] : []),
    // Push to open decides the hinge by itself.
    ...(finish.opening === 'handles' && has('base', 'sink', 'wall', 'larder', 'island') ? [row('hinges', 'Door hinges', `Blum ${hinge.name}`, app('hinges', hinge.note))] : []),
    ...(has('wall') ? [row('lift', 'Wall cabinet doors', lift.key === 'doors' ? lift.name : `Blum ${lift.name}`, app('lift', lift.note))] : []),
    ...(finish.customs ?? []).filter((c) => !isPart(c.category)).map((c) => row(c.id as ChoiceKey, CATEGORIES[c.category], c.name, 'Your own choice', { color: c.color })),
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
