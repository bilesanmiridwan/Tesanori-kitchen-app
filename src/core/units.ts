/** All geometry is stored in whole millimetres. Units only affect what people read and type. */
export type Market = 'NG' | 'US'

export const MARKETS: Record<Market, { name: string; units: string; currency: string }> = {
  NG: { name: 'Nigeria', units: 'Millimetres', currency: 'Naira' },
  US: { name: 'United States', units: 'Feet and inches', currency: 'US dollars' },
}

const INCH = 25.4

function fraction(eighths: number) {
  if (eighths === 0) return ''
  const div = eighths % 4 === 0 ? 4 : eighths % 2 === 0 ? 2 : 1
  return `-${eighths / div}/${8 / div}`
}

/** 3600 → "3600 mm" (NG) or 11′ 9-3/4″ (US, nearest 1/8 inch). */
export function formatLength(mm: number, market: Market): string {
  if (market === 'NG') return `${Math.round(mm)} mm`
  const eighths = Math.round((mm / INCH) * 8)
  const feet = Math.floor(eighths / 96)
  const inches = Math.floor((eighths % 96) / 8)
  const text = `${inches}${fraction(eighths % 8)}″`
  return feet ? `${feet}′ ${text}` : text
}

/** Cabinet widths read as plain inches in the US (24″), not feet. */
export function formatWidth(mm: number, market: Market): string {
  return market === 'NG' ? `${Math.round(mm)} mm` : `${Math.round((mm / INCH) * 8) / 8}″`
}

/**
 * Reads what a person typed. NG: millimetres, or metres when the text says "m" or the number is under 20.
 * US: 12' 6-1/2", 12' 6 1/2", 12ft 6in, 150" or a bare number of inches. Returns null when it cannot be read.
 */
/** For thin things: a plain number is always millimetres, never metres. */
export const parseThin = (input: string, market: Market) => parseLength(market === 'NG' && /^\s*\d+([.,]\d+)?\s*$/.test(input) ? `${input.trim().replace(',', '.')} mm` : input, market)
export function parseLength(input: string, market: Market): number | null {
  const text = input.trim().toLowerCase().replace(/[′’]/g, "'").replace(/[″”]/g, '"').replace(/,/g, '')
  if (!text) return null
  if (market === 'NG') {
    const match = /^(\d+(?:\.\d+)?)\s*(mm|cm|m)?$/.exec(text)
    if (!match) return null
    const value = Number(match[1])
    const unit = match[2] ?? (value < 20 ? 'm' : 'mm')
    return positive(value * (unit === 'm' ? 1000 : unit === 'cm' ? 10 : 1))
  }
  let rest = text
  let feet = 0
  const ft = /^(\d+(?:\.\d+)?)\s*(?:'|ft|feet)\s*/.exec(rest)
  if (ft) {
    feet = Number(ft[1])
    rest = rest.slice(ft[0].length)
  }
  rest = rest.replace(/\s*(?:"|inches|in)$/, '').trim()
  if (!rest) return ft ? positive(feet * 12 * INCH) : null
  const inch = /^(?:(\d+(?:\.\d+)?)(?:[\s-]+(\d+)\/(\d+))?|(\d+)\/(\d+))$/.exec(rest)
  if (!inch) return null
  const top = Number(inch[2] ?? inch[4] ?? 0)
  const bottom = Number(inch[3] ?? inch[5] ?? 1)
  if (!bottom) return null
  return positive((feet * 12 + Number(inch[1] ?? 0) + top / bottom) * INCH)
}

function positive(mm: number) {
  const value = Math.round(mm)
  return value > 0 ? value : null
}

export const formatArea = (squareMm: number, market: Market) =>
  market === 'US' ? `${Math.round(squareMm / 92_903.04)} sq ft` : `${(squareMm / 1e6).toFixed(1)} m²`
