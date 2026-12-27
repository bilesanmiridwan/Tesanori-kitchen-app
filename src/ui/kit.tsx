import { useState, type ReactNode } from 'react'
import { Pressable, StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native'
import { formatLength, parseLength, type Market } from '../core/units'

/** tesanori.com: forest, paper, sand, mist; Instrument Serif capitals over Inter; Pinyon Script for the hand. */
export const C = {
  forest: '#1c2a1d', paper: '#f2efe7', card: '#fbfaf6', sand: '#e6b896', mist: '#c9cfc4',
  ink: '#18201a', soft: '#555a53', clay: '#a84f2c', line: 'rgba(24,32,26,0.18)', lineLight: 'rgba(242,239,231,0.28)',
}
export const F = { serif: 'InstrumentSerif_400Regular', sans: 'Inter_400Regular', medium: 'Inter_500Medium', bold: 'Inter_600SemiBold', hand: 'PinyonScript_400Regular' }

export function Title({ children, size = 34, light, level = 1 }: { children: ReactNode; size?: number; light?: boolean; level?: 1 | 2 | 3 }) {
  return (
    <Text role="heading" aria-level={level} style={{ fontFamily: F.serif, fontSize: size, lineHeight: size * 1.02, textTransform: 'uppercase', letterSpacing: -0.2, color: light ? C.paper : C.ink }}>
      {children}
    </Text>
  )
}

export function Body({ children, tone = 'ink', size = 15 }: { children: ReactNode; tone?: 'ink' | 'soft' | 'light' | 'clay'; size?: number }) {
  const color = { ink: C.ink, soft: C.soft, light: 'rgba(242,239,231,0.84)', clay: C.clay }[tone]
  return <Text style={{ fontFamily: F.sans, fontSize: size, lineHeight: size * 1.5, color }}>{children}</Text>
}

type Kind = 'fill' | 'dark' | 'line' | 'lineLight'
export function Button({ label, onPress, kind = 'dark', disabled, small, style, hint }: { label: string; onPress: () => void; kind?: Kind; disabled?: boolean; small?: boolean; style?: StyleProp<ViewStyle>; hint?: string }) {
  const colors: Record<Kind, { bg: string; fg: string; border: string }> = {
    fill: { bg: C.sand, fg: C.forest, border: C.sand },
    dark: { bg: C.forest, fg: C.paper, border: C.forest },
    line: { bg: 'transparent', fg: C.ink, border: C.line },
    lineLight: { bg: 'transparent', fg: C.paper, border: C.lineLight },
  }
  const c = colors[kind]
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.button, { backgroundColor: c.bg, borderColor: c.border, paddingHorizontal: small ? 16 : 24, minHeight: small ? 44 : 52, opacity: disabled ? 0.38 : pressed ? 0.78 : 1 }, style]}
    >
      <Text style={{ fontFamily: F.medium, fontSize: small ? 14 : 16, color: c.fg, textAlign: 'center' }}>{label}</Text>
    </Pressable>
  )
}

export function Choice<T extends string>({ options, value, onChange, label, light }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; label: string; light?: boolean }) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={[styles.choice, light && { borderColor: C.lineLight, backgroundColor: 'transparent' }]}>
      {options.map((o) => {
        const on = o.value === value
        return (
          <Pressable key={o.value} accessibilityRole="radio" accessibilityLabel={o.label} accessibilityState={{ checked: on }} aria-checked={on} onPress={() => onChange(o.value)} style={[styles.option, on && { backgroundColor: light ? C.sand : C.forest }]}>
            <Text style={{ fontFamily: F.medium, fontSize: 14, color: on ? (light ? C.forest : C.paper) : light ? C.paper : C.ink }}>{o.label}</Text>
          </Pressable>
        )
      })}
    </View>
  )
}

export function Field({ label, error, style, ...input }: TextInputProps & { label: string; error?: string }) {
  return (
    <View style={[{ gap: 6 }, style as StyleProp<ViewStyle>]}>
      <Text style={styles.label}>{label}</Text>
      <TextInput accessibilityLabel={label} placeholderTextColor="#84897f" {...input} style={[styles.input, input.multiline && { minHeight: 96, paddingTop: 12, textAlignVertical: 'top' }, error ? { borderColor: C.clay } : null]} />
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

export function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="radio" accessibilityLabel={label} accessibilityState={{ checked: on }} aria-checked={on} onPress={onPress} style={{ minHeight: 44, minWidth: 60, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: on ? C.forest : C.line, backgroundColor: on ? C.forest : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontFamily: F.medium, fontSize: 14, color: on ? C.paper : C.ink }}>{label}</Text>
    </Pressable>
  )
}

export function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View accessible accessibilityLabel={`${label}: ${value}`}>
      <Text style={{ fontFamily: F.serif, fontSize: 28, color: C.ink }}>{value}</Text>
      <Text style={styles.label}>{label}</Text>
    </View>
  )
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>
}

export const styles = StyleSheet.create({
  button: { borderRadius: 999, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 10 },
  choice: { flexDirection: 'row', alignSelf: 'flex-start', borderRadius: 999, borderWidth: 1, borderColor: C.line, padding: 3, backgroundColor: C.card },
  option: { minHeight: 44, paddingHorizontal: 16, borderRadius: 999, justifyContent: 'center' },
  label: { fontFamily: F.medium, fontSize: 13, color: C.soft },
  input: { minHeight: 48, borderWidth: 1, borderColor: C.line, borderRadius: 12, paddingHorizontal: 14, fontFamily: F.sans, fontSize: 16, color: C.ink, backgroundColor: C.card },
  error: { fontFamily: F.sans, fontSize: 13, lineHeight: 18, color: C.clay },
  card: { backgroundColor: C.card, borderRadius: 18, borderWidth: 1, borderColor: C.line, padding: 18, gap: 12 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignItems: 'center' },
})
