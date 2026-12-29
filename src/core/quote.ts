import { catalogue } from './catalog'
import { checks, worktopLength, type Design } from './layout'
import { ownGroups, whereIs } from './assign'
import { applicationOf, checkFit, fitLine } from './hardware'
import { CATEGORIES, choice, finishName, fittings, isPart, labelOf, materialOf, materials, PARTS, SLOTS, slotsIn, sourceOf, valueLabel, WORKTOP_LENGTH, type Fitting } from './materials'
import { decisions } from './progress'
import { areas, HANDLES, hostOf, joinedTo, wallName, walls, wallsInside } from './room'
import { formatArea, formatLength, formatWidth, MARKETS } from './units'

export interface Contact {
  name: string
  email: string
  phone: string
  location: string
  project: 'New kitchen' | 'Renovation'
  message: string
}

export function contactErrors(c: Contact): Partial<Record<keyof Contact, string>> {
  const errors: Partial<Record<keyof Contact, string>> = {}
  if (!c.name.trim()) errors.name = 'Enter your name.'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email.trim())) errors.email = 'Enter an email address we can reply to.'
  if (c.phone.trim() && c.phone.replace(/\D/g, '').length < 7) errors.phone = 'Check the phone number.'
  if (!c.location.trim()) errors.location = 'Enter the city or area of the kitchen.'
  return errors
}

/** One line per distinct cabinet and width. */
export function schedule(design: Design) {
  const spec = catalogue(design.market)
  const rows = new Map<string, { name: string; width: number; size?: string; count: number }>()
  for (const i of design.items) {
    const mm = (v: number) => formatLength(v, design.market)
    // Only sizes changed from the catalogue are spelled out.
    const size = [i.depth ? `${mm(i.depth)} deep` : '', i.height ? `${mm(i.height)} high` : ''].filter(Boolean).join(', ') || undefined
    const key = `${i.kind}-${i.width}-${size}`
    const row = rows.get(key) ?? { name: spec[i.kind].name, width: i.width, ...(size ? { size } : null), count: 0 }
    row.count++
    rows.set(key, row)
  }
  return [...rows.values()]
}

/** The full request as plain text: enough to redraw the room without the app. */
export function quoteText(design: Design, contact: Contact): string {
  return [
    'TESANORI KITCHEN: QUOTE REQUEST',
    '',
    `Name: ${contact.name.trim()}`,
    `Email: ${contact.email.trim()}`,
    ...(contact.phone.trim() ? [`Phone: ${contact.phone.trim()}`] : []),
    `Location: ${contact.location.trim()} (${MARKETS[design.market].name})`,
    `Project: ${contact.project}`,
    `Quote currency: ${MARKETS[design.market].currency}`,
    ...(contact.message.trim() ? ['', 'MESSAGE', contact.message.trim()] : []),
    '',
    specText(design),
  ].join('\n')
}

/** The room, cabinets and materials in words, for a quote or for the person's own records. */
export function specText(design: Design): string {
  const { market, room } = design
  const len = (mm: number) => formatLength(mm, market)
  const spec = catalogue(market)
  const { finish } = design
  const needs = materials(design)
  const link = (id: string) => { const at = finish.customs?.find((c) => c.id === id)?.link; return at ? `, ${at}` : '' }
  const open = decisions(design).filter((d) => !d.sure).map((d) => d.label.toLowerCase())
  const source = { scan: 'iPhone scan, checked by the customer', measured: 'Measured by the customer', sample: design.room.existing.length ? 'SAMPLE ROOM (not a real kitchen)' : 'TESANORI LAYOUT (room not measured yet)' }[room.source]
  const sides = walls(room)
  return [
    `ROOM (${source})`,
    `Ceiling: ${len(room.height)}`,
    `Floor area: ${formatArea(areas(room).floor, market)}`,
    ...sides.filter((w) => hostOf(room, w.index) === w.index).map((w) => {
      const holes = room.openings.filter((o) => o.wall === w.index).map((o) => `${o.kind} ${len(o.width)} wide at ${len(o.offset)}${o.kind === 'door' ? ` (hinge ${o.hinge ?? 'left'}, opens ${o.swing === 'out' ? 'outwards' : 'inwards'}, ${HANDLES[o.handle ?? 'lever'].toLowerCase()})` : ''}`)
      const inside = wallsInside(room).find((p) => p.id === w.partition)
      const joins = inside ? (['a', 'b'] as const).flatMap((end) => joinedTo(room, inside, end) ?? []).map((j) => wallName(j.index, room)) : []
      return `${wallName(w.index, room)}: ${len(w.length)}${w.open ? ' (open side)' : `, ${len(w.thickness)} thick`}${inside ? `, inside the room${joins.length ? `, joined to ${joins.join(' and ')}` : ''}` : ''}${holes.length ? `; ${holes.join('; ')}` : ''}`
    }),
    '',
    'CABINETS',
    ...(design.items.length ? schedule(design).map((r) => `${r.count} x ${r.name}, ${formatWidth(r.width, market)}${r.size ? `, ${r.size}` : ''}`) : ['None placed']),
    `Worktop run: ${len(worktopLength(market, design.items))} (Egger worktops come in ${len(WORKTOP_LENGTH)} lengths)`,
    '',
    'POSITIONS (from the first corner of each wall)',
    ...design.items.map((i) => i.wall === null
      ? `${spec[i.kind].name} ${formatWidth(i.width, market)}: centre ${len(i.x)} across, ${len(i.y)} down${i.turned ? ', turned' : ''}`
      : `${wallName(i.wall, room)}, ${len(i.offset)}: ${spec[i.kind].name} ${formatWidth(i.width, market)}`),
    '',
    `FINISHES: ${finishName(finish)}`,
    ...slotsIn(design.items).map((s) => { const v = valueLabel(finish, s === 'worktop' || s === 'splashback' ? s : 'front', choice(finish, s)); return `${SLOTS[s]}: ${v.name}, ${v.note}${v.note.startsWith('Your own') ? link(finish[s]) : `. ${sourceOf(s, finish[s])}`}` }),
    ...ownGroups(market, design.items).map((g) => { const v = valueLabel(finish, g.part, g.value); return `${PARTS[g.part]} for ${whereIs(design, g.items)}: ${v.name}, ${v.note}${link(g.value.split(' ')[0]!)}` }),
    ...(finish.customs ?? []).filter((c) => !isPart(c.category)).map((c) => `${CATEGORIES[c.category]}: ${c.name}, chosen by the customer${link(c.id)}`),
    `Opening: ${finish.opening === 'push' ? 'push to open, no handles (Blum TIP-ON)' : finish.pull ? `handles, ${valueLabel(finish, 'pull', finish.pull).name}` : 'handles, to be chosen'}`,
    ...(design.items.length ? ['', 'BLUM FITTINGS (configurator web code, page in the 2024/2025 catalogue PDF)', ...fittings(design).map((f) => { const kind = ({ Drawers: 'drawers', 'Door hinges': 'hinges', 'Wall cabinet lifts': 'lift' } as Record<string, Fitting>)[f.use]!; const app = checkFit(design, kind) && applicationOf(finish, kind); return `${f.use}: ${f.name}, ${app ? `${app.code}, p. ${app.order}. ${fitLine(design, kind)}` : 'TIP-ON version to be confirmed'}` }), ''] : []),
    'Availability: not checked with the supplier yet, for boards and fittings',
    open.length ? `Still open: ${open.join(', ')}` : 'All choices confirmed by the customer',
    ...(design.items.length ? ['', 'MATERIALS (estimate, before cutting waste)', ...needs.boards.map((b) => `${b.use}: ${b.area.toFixed(1)} m² of ${labelOf(materialOf(finish, b.id))}`), ...needs.fittings.map((f) => `${f.name}: ${f.count}${f.unit}`)] : []),
    ...(checks(room, market, design.items).length ? ['', 'PLANNING NOTES', ...checks(room, market, design.items).map((c) => c.text)] : []),
    '',
    'Sizes are for planning. A site measure is needed before anything is made.',
  ].join('\n')
}
