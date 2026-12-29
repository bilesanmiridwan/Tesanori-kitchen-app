/** Handle styles the app can draw. They show a type and a colour: the pack's own handle entries have no picture or size. */
export const STYLES = { bar: 'Bar handle', slim: 'Slim bar', knob: 'Round knob', cup: 'Cup handle', edge: 'Edge pull' } as const
export const METALS = { black: ['Black', '#262622'], brass: ['Brass', '#b8975a'], steel: ['Brushed steel', '#a3a69f'], bronze: ['Bronze', '#6a4a34'] } as const
export type Style = keyof typeof STYLES
export type Metal = keyof typeof METALS

export const parsePull = (value: string) => {
  const [style, metal] = value.split(' ') as [Style, Metal]
  return { style: style in STYLES ? style : ('bar' as const), metal: metal in METALS ? metal : ('black' as const) }
}
export const isPull = (value: string) => {
  const [style, metal, more] = value.split(' ')
  return more === undefined && Object.hasOwn(STYLES, style ?? '') && Object.hasOwn(METALS, metal ?? '')
}
export const pullLabel = (value: string) => {
  const { style, metal } = parsePull(value)
  return `${STYLES[style]}, ${METALS[metal][0].toLowerCase()}`
}
export const PULLS = { first: 'bar black', metal: (value: string) => METALS[parsePull(value).metal][1] }
