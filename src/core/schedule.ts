import { inZone, ownGroups, whereIs } from './assign'
import { catalogue } from './catalog'
import { applicationOf, checkFit, fitLine, fitting } from './hardware'
import { worktopLength, type Design, type Item } from './layout'
import { CATEGORIES, choice, DRAWERS, familyLabel, HINGES, isCustom, LIFTS, materialOf, materials, parseValue, PARTS, SLOTS, sourceOf, valueLabel, type Fitting, type Part, type Slot } from './materials'
import { decisions } from './progress'
import { formatLength } from './units'

/** One line of the finish schedule. A blank field means the catalogue or the person has not said. */
export interface FinishRow {
  key: string
  zone: string
  application: string
  product: string
  maker: string
  code: string
  color?: string
  source: string
  /** Only what the model can count or measure. */
  quantity: string
  note: string
  link?: string
}
const TBC = 'To be confirmed'

/** Handles counted from the fronts as drawn: one for each door, three for a drawer cabinet. */
const handles = (items: Item[]) => items.reduce((sum, i) => sum + (i.kind === 'drawers' ? 3 : i.kind === 'dishwasher' || i.kind === 'hob' ? 1 : Math.max(1, Math.round(i.width / 480))), 0)

/** Read from what the model is made of. Only choices the person has confirmed are in it. */
export function finishSchedule(design: Design): { rows: FinishRow[]; open: string[] } {
  const { market, items, finish } = design
  const all = decisions(design)
  const need = materials(design)
  const amount = (part: Part, slot: Slot | 'pull', value: string, on: Item[]): string => {
    if (!on.length) return ''
    if (part === 'pull') return String(handles(on))
    if (part === 'worktop') return `${formatLength(worktopLength(market, on), market)} run`
    const use = { lower: 'Base cabinet fronts', island: 'Island fronts and sides', upper: 'Wall cabinet fronts', tall: 'Tall cabinet fronts', splashback: 'Splashback' }[slot as Exclude<Slot, 'worktop'>]
    const area = need.boards.find((b) => b.use === use && b.value === value)?.area
    return area ? `${area.toFixed(1)} m²` : ''
  }
  const surface = (key: string, part: Part, slot: Slot | 'pull', value: string, on: Item[], zone: string): FinishRow => {
    const { id, family } = parseValue(value)
    const { name, color } = valueLabel(finish, part, value)
    const base = { key, zone, color, product: name, quantity: amount(part, slot, value, on) }
    const own = isCustom(id) ? finish.customs?.find((c) => c.id === id) : undefined
    if (own) return { ...base, application: PARTS[part], maker: '', code: '', source: own.link ? 'Link from the customer' : 'Added by the customer', link: own.link, note: valueLabel(finish, part, value).note }
    if (part === 'pull') return { ...base, application: PARTS.pull, maker: TBC, code: '', source: 'TESANORI drawing', note: 'Style and colour only' }
    const d = materialOf(finish, id)
    return { ...base, application: PARTS[part], maker: d.brand, code: [d.code, d.texture].filter(Boolean).join(' '), source: sourceOf(slot as Slot, id), note: `${familyLabel(family)}${d.reference ? '. Design reference only' : ''}` }
  }
  const mechanical = (kind: Fitting, use: string, name: string, quantity: string): FinishRow => {
    const app = checkFit(design, kind) ? applicationOf(finish, kind) : undefined
    const parts = fitting(finish, kind)?.parts
    return {
      key: kind, zone: use, application: app ? app.name : 'Fitting', product: name, maker: name === 'Hinged doors' ? '' : 'Blum', quantity,
      code: app ? [`Application ${app.code}`, ...(parts?.length ? [`Parts ${parts.join(', ')}`] : [])].join('. ') : '',
      source: app ? `Blum catalogue 2024/2025, PDF p. ${app.order}, planning p. ${app.planning}` : '', note: fitLine(design, kind),
    }
  }
  const spec = catalogue(market)
  const rows = all.filter((d) => d.sure).flatMap((d): FinishRow[] => {
    if (d.slot) {
      const { part, plain } = inZone(market, items, d.slot)
      return [surface(d.key, part, d.slot, choice(finish, d.key), plain, SLOTS[d.slot])]
    }
    if (d.key.startsWith('own:')) {
      const g = ownGroups(market, items).find((x) => x.key === d.key)!
      return [surface(d.key, g.part, g.slot, g.value, g.items, whereIs(design, g.items))]
    }
    if (d.key === 'opening') {
      if (finish.opening === 'handles' && finish.pull) return [surface('opening', 'pull', 'pull', finish.pull, inZone(market, items, 'pull').plain, 'Every cabinet')]
      return [{ key: 'opening', zone: 'Every cabinet', application: 'Opening', product: d.name, maker: finish.opening === 'push' ? 'Blum' : TBC, code: '', source: '', quantity: '', note: d.note }]
    }
    if (d.key === 'drawers') return [mechanical('drawers', spec.drawers.name, DRAWERS.find((x) => x.key === finish.drawers)!.name, String(items.filter((i) => i.kind === 'drawers').length * 3))]
    // The number of hinges depends on the weight of the door, which the model does not know.
    if (d.key === 'hinges') return [mechanical('hinges', 'Doors', HINGES.find((x) => x.key === finish.hinges)!.name, '')]
    if (d.key === 'lift') return [mechanical('lift', SLOTS.upper, LIFTS.find((x) => x.key === finish.lift)!.name, need.fittings.find((f) => f.name.endsWith('lifts')) ? `${need.fittings.find((f) => f.name.endsWith('lifts'))!.count} sets` : '')]
    const c = finish.customs?.find((x) => x.id === d.key)
    return c ? [{ key: c.id, zone: 'Whole kitchen', application: CATEGORIES[c.category], product: c.name, maker: '', code: '', color: c.color, source: c.link ? 'Link from the customer' : 'Added by the customer', link: c.link, quantity: '', note: 'Your own choice, to be checked' }] : []
  })
  return { rows, open: all.filter((d) => !d.sure).map((d) => d.label) }
}
