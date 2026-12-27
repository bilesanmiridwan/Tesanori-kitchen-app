import { useState, type ReactNode } from 'react'
import { Pressable, StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native'
import { formatLength, parseLength, type Market } from '../core/units'

/** The colours, faces and rules of tesanori.com and its Figma file. Deep green carries drawings, mist and paper carry the story. */
export const C = {
  forest: '#1c2a1d', green: '#344a2e', mist: '#d0d8c7', paper: '#f2efe7', stone: '#e6e2d6', white: '#ffffff',
  ink: '#18201a', soft: '#555a53', sage: '#b4c2ab', terracotta: '#b25b37', clay: '#a04a28', peach: '#ffb27e',
  line: 'rgba(24,32,26,0.22)', lineLight: 'rgba(242,239,231,0.34)',
}
export const F = { serif: 'InstrumentSerif_400Regular', sans: 'Inter_400Regular', medium: 'Inter_500Medium', bold: 'Inter_600SemiBold', hand: 'PinyonScript_400Regular' }

export function Title({ children, size = 40, light, center, level = 1 }: { children: ReactNode; size?: number; light?: boolean; center?: boolean; level?: 1 | 2 | 3 }) {
  return (
    <Text role="heading" aria-level={level} style={{ fontFamily: F.serif, fontSize: size, lineHeight: size * 0.96, textTransform: 'uppercase', letterSpacing: size * -0.012, color: light ? C.paper : C.ink, textAlign: center ? 'center' : 'left' }}>
      {children}
    </Text>
  )
}

export function Body({ children, tone = 'ink', size = 15, center }: { children: ReactNode; tone?: 'ink' | 'soft' | 'light' | 'clay'; size?: number; center?: boolean }) {
  const color = { ink: C.ink, soft: C.soft, light: C.paper, clay: C.clay }[tone]
  return <Text style={{ fontFamily: F.sans, fontSize: size, lineHeight: size * 1.5, color, textAlign: center ? 'center' : 'left' }}>{children}</Text>
}

/** Small spaced capitals, used for switches, counters and quiet actions. */
export function Caps({ children, color = C.ink, size = 11 }: { children: ReactNode; color?: string; size?: number }) {
  return <Text style={{ fontFamily: F.bold, fontSize: size, lineHeight: size * 1.5, letterSpacing: size * 0.14, textTransform: 'uppercase', color }}>{children}</Text>
}

type Kind = 'main' | 'line' | 'lineLight'
/** `small` buttons are underlined capitals, like “See more” on the website. */
export function Button({ label, onPress, kind = 'main', disabled, small, style, hint }: { label: string; onPress: () => void; kind?: Kind; disabled?: boolean; small?: boolean; style?: StyleProp<ViewStyle>; hint?: string }) {
  const c = { main: { bg: C.terracotta, fg: C.white, border: C.terracotta }, line: { bg: 'transparent', fg: C.ink, border: C.line }, lineLight: { bg: 'transparent', fg: C.paper, border: C.lineLight } }[kind]
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [small ? styles.quiet : [styles.button, { backgroundColor: c.bg, borderColor: c.border }], { opacity: disabled ? 0.4 : pressed ? 0.75 : 1 }, style]}
    >
      {small ? (
        <View style={{ borderBottomWidth: 1, borderColor: c.fg, paddingBottom: 2 }}><Caps color={c.fg}>{label}</Caps></View>
      ) : (
        <Text style={{ fontFamily: F.medium, fontSize: 15, color: c.fg, textAlign: 'center' }}>{label}</Text>
      )}
    </Pressable>
  )
}

/** Two options sit either side of a rule, as in the website’s Render and Drawing switch. More become underlined tabs. */
export function Choice<T extends string>({ options, value, onChange, label, light }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; label: string; light?: boolean }) {
  const ink = light ? C.paper : C.ink
  const pair = options.length === 2
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: pair ? 12 : 22 }}>
      {options.map((o, i) => {
        const on = o.value === value
        return (
          <View key={o.value} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            {pair && i ? <View style={{ width: 52, height: 1, backgroundColor: light ? C.lineLight : C.line, alignItems: value === options[0]!.value ? 'flex-start' : 'flex-end' }}><View style={{ width: 26, height: 1, backgroundColor: ink }} /></View> : null}
            <Pressable accessibilityRole="radio" accessibilityLabel={o.label} accessibilityState={{ checked: on }} aria-checked={on} onPress={() => onChange(o.value)} style={{ minHeight: 44, minWidth: 32, justifyContent: 'center', alignItems: 'center' }}>
              <View style={{ borderBottomWidth: 1, borderColor: on && !pair ? ink : 'transparent', paddingBottom: 3, paddingTop: 4 }}><Caps color={on ? ink : light ? C.sage : C.soft}>{o.label}</Caps></View>
            </Pressable>
          </View>
        )
      })}
    </View>
  )
}

export function Field({ label, error, style, big, ...input }: TextInputProps & { label: string; error?: string; big?: boolean }) {
  return (
    <View style={[{ gap: big ? 0 : 8 }, style as StyleProp<ViewStyle>]}>
      <Text style={styles.label}>{label}</Text>
      <TextInput accessibilityLabel={label} placeholderTextColor="#6b716c" {...input} style={[big ? styles.measure : styles.input, input.multiline && { minHeight: 110, paddingTop: 16, textAlignVertical: 'top' }, error ? { borderColor: C.clay } : null]} />
      {error ? <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text> : null}
    </View>
  )
}

/** A length that is checked when the person leaves the field. `onChange` returns an error, or null when accepted. */
export function LengthField({ label, value, market, onChange, style, allowZero }: { label: string; value: number; market: Market; allowZero?: boolean; onChange: (mm: number) => string | null; style?: StyleProp<ViewStyle> }) {
  const [draft, setDraft] = useState<string | null>(null)
  const [error, setError] = useState<string>()
  const finish = () => {
    if (draft === null) return
    const mm = allowZero && /^0+(\.0+)?\s*(mm|cm|m|″|"|in)?$/.test(draft.trim()) ? 0 : parseLength(draft, market)
    if (mm === null) return setError(market === 'NG' ? 'Type a length such as 3600.' : 'Type a length such as 12′ 6″.')
    const problem = mm === value ? null : onChange(mm)
    setError(problem ?? undefined)
    if (!problem) setDraft(null)
  }
  return (
    <Field
      big
      label={label}
      style={style}
      error={error}
      value={draft ?? formatLength(value, market)}
      onChangeText={setDraft}
      onFocus={() => setDraft((d) => d ?? formatLength(value, market))}
      onBlur={finish}
      onSubmitEditing={finish}
      returnKeyType="done"
      keyboardType={market === 'NG' ? 'numbers-and-punctuation' : 'default'}
      selectTextOnFocus
    />
  )
}

/** A width in the serif, underlined when chosen. */
export function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="radio" accessibilityLabel={label} accessibilityState={{ checked: on }} aria-checked={on} onPress={onPress} style={{ minHeight: 44, minWidth: 44, justifyContent: 'center' }}>
      <Text style={{ fontFamily: F.serif, fontSize: 24, lineHeight: 28, color: on ? C.ink : C.soft, borderBottomWidth: 2, borderColor: on ? C.terracotta : 'transparent' }}>{label}</Text>
    </Pressable>
  )
}

export function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View accessible accessibilityLabel={`${label}: ${value}`} style={{ gap: 4 }}>
      <Text style={styles.label}>{label}</Text>
      <Text style={{ fontFamily: F.serif, fontSize: 38, lineHeight: 40, color: C.ink }}>{value}</Text>
    </View>
  )
}

/** A block that opens with a hairline. */
export function Section({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ borderTopWidth: 1, borderColor: C.line, paddingTop: 20, gap: 14 }, style]}>{children}</View>
}

/** One option in a list, with a dot that fills when chosen. */
export function Row({ name, note, on, onPress }: { name: string; note: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="radio" accessibilityLabel={`${name}. ${note}`} accessibilityState={{ checked: on }} aria-checked={on} onPress={onPress} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 14, borderTopWidth: 1, borderColor: C.line, opacity: pressed ? 0.7 : 1 })}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontFamily: F.serif, fontSize: 24, lineHeight: 26, color: C.ink }}>{name}</Text>
        <Body tone="soft" size={13}>{note}</Body>
      </View>
      <View style={{ width: 18, height: 18, borderRadius: 9, borderWidth: 1, borderColor: on ? C.terracotta : C.soft, alignItems: 'center', justifyContent: 'center' }}>
        {on ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: C.terracotta }} /> : null}
      </View>
    </Pressable>
  )
}

/** A message that needs reading, on mist. */
export function Notice({ children }: { children: ReactNode }) {
  return <View accessibilityLiveRegion="polite" style={{ backgroundColor: C.mist, padding: 16, borderLeftWidth: 2, borderColor: C.terracotta }}><Body>{children}</Body></View>
}

export const styles = StyleSheet.create({
  button: { minHeight: 56, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 12, paddingHorizontal: 24 },
  quiet: { minHeight: 44, justifyContent: 'center', alignItems: 'flex-start' },
  label: { fontFamily: F.sans, fontSize: 13, lineHeight: 18, color: C.soft },
  input: { minHeight: 56, borderWidth: 1, borderColor: C.line, borderRadius: 12, paddingHorizontal: 18, fontFamily: F.sans, fontSize: 16, color: C.ink, backgroundColor: C.white },
  measure: { minHeight: 48, borderBottomWidth: 1, borderColor: C.ink, paddingVertical: 4, paddingHorizontal: 0, borderRadius: 0, fontFamily: F.serif, fontSize: 28, color: C.ink, backgroundColor: 'transparent' },
  error: { fontFamily: F.sans, fontSize: 13, lineHeight: 18, color: C.clay, marginTop: 6 },
  row: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 20, rowGap: 6, alignItems: 'center' },
  fields: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 24, rowGap: 18 },
})
