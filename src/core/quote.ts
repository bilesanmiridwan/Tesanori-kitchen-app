import { catalogue } from './catalog'
import { checks, worktopLength, type Design } from './layout'
import { decorLabel, finishName, materials, WORKTOP_LENGTH } from './materials'
import { decisions } from './progress'
import { areas, wallName, walls } from './room'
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
  const rows = new Map<string, { name: string; width: number; count: number }>()
  for (const i of design.items) {
    const key = `${i.kind}-${i.width}`
    const row = rows.get(key) ?? { name: spec[i.kind].name, width: i.width, count: 0 }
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
  const open = decisions(design).filter((d) => !d.sure).map((d) => d.label.toLowerCase())
  const source = { scan: 'iPhone scan, checked by the customer', measured: 'Measured by the customer', sample: 'SAMPLE ROOM (not a real kitchen)' }[room.source]
  const sides = walls(room)
  return [
    `ROOM (${source})`,
    `Ceiling: ${len(room.height)}`,
    `Floor area: ${formatArea(areas(room).floor, market)}`,
    ...sides.map((w) => {
      const holes = room.openings.filter((o) => o.wall === w.index).map((o) => `${o.kind} ${len(o.width)} wide at ${len(o.offset)}`)
      return `${wallName(w.index)}: ${len(w.length)}${w.open ? ' (open side)' : ''}${holes.length ? `; ${holes.join('; ')}` : ''}`
    }),
    '',
    'CABINETS',
    ...(design.items.length ? schedule(design).map((r) => `${r.count} x ${r.name}, ${formatWidth(r.width, market)}`) : ['None placed']),
    `Worktop run: ${len(worktopLength(market, design.items))} (Egger worktops come in ${len(WORKTOP_LENGTH)} lengths)`,
    '',
    'POSITIONS (from the first corner of each wall)',
    ...design.items.map((i) => i.wall === null
      ? `${spec[i.kind].name} ${formatWidth(i.width, market)}: centre ${len(i.x)} across, ${len(i.y)} down${i.turned ? ', turned' : ''}`
      : `${wallName(i.wall)}, ${len(i.offset)}: ${spec[i.kind].name} ${formatWidth(i.width, market)}`),
    '',
    `FINISHES: ${finishName(finish)} (Egger)`,
    `Lower cabinets: ${decorLabel(finish.lower)}`,
    `Wall and tall: ${decorLabel(finish.upper)}`,
    `Worktop: ${decorLabel(finish.worktop)} (Egger 38 mm, stock to be confirmed)`,
    `Splashback: ${decorLabel(finish.splashback)}`,
    `Opening: ${finish.opening === 'push' ? 'push to open, no handles (Blum TIP-ON)' : 'handles, to be chosen'}`,
    open.length ? `Still open: ${open.join(', ')}` : 'All choices confirmed by the customer',
    ...(design.items.length ? ['', 'MATERIALS (estimate, before cutting waste)', ...needs.boards.map((b) => `${b.use}: ${b.area.toFixed(1)} m² of ${decorLabel(b.code)}`), ...needs.fittings.map((f) => `${f.name}: ${f.count}${f.unit}`)] : []),
    ...(checks(room, market, design.items).length ? ['', 'PLANNING NOTES', ...checks(room, market, design.items).map((c) => c.text)] : []),
    '',
    'Sizes are for planning. A site measure is needed before anything is made.',
  ].join('\n')
}
