import { catalogue, PALETTES } from './catalog'
import { checks, worktopLength, type Design } from './layout'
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
  const { market, room } = design
  const len = (mm: number) => formatLength(mm, market)
  const spec = catalogue(market)
  const palette = PALETTES.find((p) => p.key === design.palette) ?? PALETTES[0]!
  const source = { scan: 'iPhone scan, checked by the customer', measured: 'Measured by the customer', sample: 'SAMPLE ROOM (not a real kitchen)' }[room.source]
  const sides = walls(room)
  return [
    'TESANORI KITCHEN: QUOTE REQUEST',
    '',
    `Name: ${contact.name.trim()}`,
    `Email: ${contact.email.trim()}`,
    ...(contact.phone.trim() ? [`Phone: ${contact.phone.trim()}`] : []),
    `Location: ${contact.location.trim()} (${MARKETS[market].name})`,
    `Project: ${contact.project}`,
    `Quote currency: ${MARKETS[market].currency}`,
    '',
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
    `Worktop run: ${len(worktopLength(market, design.items))}`,
    '',
    'POSITIONS (from the first corner of each wall)',
    ...design.items.map((i) => i.wall === null
      ? `${spec[i.kind].name} ${formatWidth(i.width, market)}: centre ${len(i.x)} across, ${len(i.y)} down${i.turned ? ', turned' : ''}`
      : `${wallName(i.wall)}, ${len(i.offset)}: ${spec[i.kind].name} ${formatWidth(i.width, market)}`),
    '',
    `PALETTE: ${palette.name}`,
    `Lower cabinets ${palette.cabinet.name}; wall and tall ${palette.upper.name}; worktop ${palette.worktop.name}; splashback ${palette.splashback.name}; hardware ${palette.hardware.name}`,
    ...(contact.message.trim() ? ['', 'MESSAGE', contact.message.trim()] : []),
    ...(checks(room, market, design.items).length ? ['', 'PLANNING NOTES', ...checks(room, market, design.items).map((c) => c.text)] : []),
    '',
    'Sizes are for planning. A site measure is needed before anything is made.',
  ].join('\n')
}
