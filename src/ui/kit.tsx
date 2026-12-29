import { Fragment, useState, type ReactNode } from 'react'
import { Pressable, StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native'
import { formatLength, parseLength, type Market } from '../core/units'
import { Icon, type IconName } from './Icon'

/** The colours and faces of tesanori.com and its Figma file. Drawings sit on deep green, controls on paper. */
export const C = {
  forest: '#1c2a1d', green: '#344a2e', mist: '#d0d8c7', paper: '#f2efe7', stone: '#e6e2d6', white: '#ffffff',
  ink: '#18201a', soft: '#555a53', sage: '#b4c2ab', terracotta: '#b25b37', clay: '#a04a28', peach: '#ffb27e',
  line: 'rgba(24,32,26,0.22)', lineLight: 'rgba(242,239,231,0.34)',
}
export const F = { serif: 'InstrumentSerif_400Regular', sans: 'Inter_400Regular', medium: 'Inter_500Medium', bold: 'Inter_600SemiBold', hand: 'PinyonScript_400Regular' }

export function Title({ children, size = 26, light, center, level = 1 }: { children: ReactNode; size?: number; light?: boolean; center?: boolean; level?: 1 | 2 | 3 }) {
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

type Kind = 'main' | 'line' | 'lineLight'
export function Button({ label, onPress, kind = 'main', icon, disabled, small, style, hint }: { label: string; onPress: () => void; kind?: Kind; icon?: IconName; disabled?: boolean; small?: boolean; style?: StyleProp<ViewStyle>; hint?: string }) {
  const c = { main: { bg: C.terracotta, fg: C.white }, line: { bg: C.stone, fg: C.ink }, lineLight: { bg: 'rgba(242,239,231,0.16)', fg: C.paper } }[kind]
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.button, { backgroundColor: c.bg, opacity: disabled ? 0.4 : pressed ? 0.75 : 1 }, small && { minHeight: 44, paddingHorizontal: 16, borderRadius: 22 }, style]}
    >
      {icon ? <Icon name={icon} size={20} color={c.fg} /> : null}
      <Text style={{ fontFamily: F.bold, fontSize: small ? 14 : 16, color: c.fg, textAlign: 'center' }}>{label}</Text>
    </Pressable>
  )
}

/** A round icon button. `label` is read out, since nothing is written on it. */
export function IconButton({ icon, label, onPress, disabled, light, hint }: { icon: IconName; label: string; onPress: () => void; disabled?: boolean; light?: boolean; hint?: string }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: light ? 'rgba(20,31,20,0.42)' : C.stone, opacity: disabled ? 0.4 : pressed ? 0.7 : 1 })}>
      <Icon name={icon} size={21} color={light ? C.paper : C.ink} />
    </Pressable>
  )
}

/** A segmented control. */
export function Choice<T extends string>({ options, value, onChange, label, light }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; label: string; light?: boolean }) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: 'row', borderRadius: 14, padding: 3, backgroundColor: light ? 'rgba(20,31,20,0.42)' : C.stone }}>
      {options.map((o) => {
        const on = o.value === value
        return (
          <Pressable key={o.value} accessibilityRole="radio" accessibilityLabel={o.label} accessibilityState={{ checked: on }} aria-checked={on} onPress={() => onChange(o.value)} style={{ flexGrow: 1, minHeight: 40, paddingHorizontal: options.length > 2 && light ? 6 : 12, borderRadius: 11, justifyContent: 'center', alignItems: 'center', backgroundColor: on ? (light ? C.paper : C.white) : 'transparent' }}>
            <Text style={{ fontFamily: on ? F.bold : F.medium, fontSize: 13, color: on ? C.ink : light ? C.paper : C.soft }}>{o.label}</Text>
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
      <TextInput accessibilityLabel={label} placeholderTextColor="#6b716c" {...input} style={[styles.input, input.multiline && { minHeight: 96, paddingTop: 14, textAlignVertical: 'top' }, error ? { borderColor: C.clay } : null]} />
      {error ? <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text> : null}
    </View>
  )
}

/** A length that is checked when the person leaves the field. `onChange` returns an error, or null when accepted. */
export function LengthField({ label, value, market, onChange, onDone, style, allowZero, autoFocus }: { label: string; value: number; market: Market; allowZero?: boolean; autoFocus?: boolean; onDone?: () => void; onChange: (mm: number) => string | null; style?: StyleProp<ViewStyle> }) {
  const [draft, setDraft] = useState<string | null>(null)
  const [error, setError] = useState<string>()
  const finish = (leaving = false) => {
    if (draft === null || draft === formatLength(value, market)) {
      setDraft(null)
      setError(undefined)
      return leaving ? undefined : onDone?.()
    }
    const mm = allowZero && /^0+(\.0+)?\s*(mm|cm|m|″|"|in)?$/.test(draft.trim()) ? 0 : parseLength(draft, market)
    if (mm === null) return setError(market === 'NG' ? 'Type a length such as 3600.' : 'Type a length such as 12′ 6″.')
    const problem = mm === value ? null : onChange(mm)
    setError(problem ?? undefined)
    if (problem) return
    setDraft(null)
    onDone?.()
  }
  return (
    <Field
      label={label}
      style={style}
      error={error}
      value={draft ?? formatLength(value, market)}
      onChangeText={setDraft}
      onFocus={() => setDraft((d) => d ?? formatLength(value, market))}
      onBlur={() => finish(true)}
      autoFocus={autoFocus}
      onKeyPress={(e) => { if (e.nativeEvent.key === 'Escape') onDone?.() }}
      onSubmitEditing={() => finish()}
      returnKeyType="done"
      keyboardType={market === 'NG' ? 'numbers-and-punctuation' : 'default'}
      selectTextOnFocus
    />
  )
}

export function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="radio" accessibilityLabel={label} accessibilityState={{ checked: on }} aria-checked={on} onPress={onPress} style={{ minHeight: 44, minWidth: 64, paddingHorizontal: 14, borderRadius: 22, justifyContent: 'center', alignItems: 'center', backgroundColor: on ? C.green : C.stone }}>
      <Text style={{ fontFamily: F.bold, fontSize: 14, color: on ? C.paper : C.ink }}>{label}</Text>
    </Pressable>
  )
}

/** Rows that belong together, on one white card. */
export function Group({ title, children }: { title?: string; children: ReactNode }) {
  const rows = (Array.isArray(children) ? children.flat() : [children]).filter(Boolean) as ReactNode[]
  return (
    <View style={{ gap: 8 }}>
      {title ? <Text role="heading" aria-level={2} style={[styles.label, { paddingLeft: 4 }]}>{title}</Text> : null}
      <View style={{ backgroundColor: C.white, borderRadius: 18, overflow: 'hidden' }}>
        {rows.map((row, i) => <Fragment key={i}>{i ? <View style={{ height: 1, marginLeft: 16, backgroundColor: C.stone }} /> : null}{row}</Fragment>)}
      </View>
    </View>
  )
}

/** One row of a group: a choice when `on` is given, an action when only `onPress` is, else a fact. */
export function Row({ name, note, value, icon, on, onPress, end }: { name: string; note?: string; value?: string; icon?: IconName; on?: boolean; onPress?: () => void; end?: IconName }) {
  const inside = (
    <>
      {icon ? <Icon name={icon} size={22} color={C.green} /> : null}
      <View style={{ flex: 1, gap: 1 }}>
        <Text style={{ fontFamily: F.medium, fontSize: 16, lineHeight: 22, color: C.ink }}>{name}</Text>
        {note ? <Body tone="soft" size={13}>{note}</Body> : null}
      </View>
      {value ? <Text style={{ fontFamily: F.medium, fontSize: 15, color: C.soft }}>{value}</Text> : null}
      {on ? <Icon name="check" size={22} color={C.terracotta} /> : on === undefined && onPress ? <Icon name={end ?? 'next'} size={18} color={C.soft} /> : null}
    </>
  )
  const row = { minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 10 } as const
  if (!onPress) return <View accessible style={row}>{inside}</View>
  return (
    <Pressable accessibilityRole={on === undefined ? 'button' : 'radio'} accessibilityLabel={[name, note, value].filter(Boolean).join('. ')} accessibilityState={on === undefined ? undefined : { checked: on }} aria-checked={on} onPress={onPress} style={({ pressed }) => [row, pressed && { backgroundColor: C.paper }]}>
      {inside}
    </Pressable>
  )
}

export function Notice({ children }: { children: ReactNode }) {
  return <View accessibilityLiveRegion="polite" style={{ backgroundColor: C.mist, padding: 14, borderRadius: 14 }}><Body size={14}>{children}</Body></View>
}

export const styles = StyleSheet.create({
  button: { minHeight: 54, borderRadius: 27, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 22 },
  label: { fontFamily: F.medium, fontSize: 13, lineHeight: 18, color: C.soft },
  input: { minHeight: 52, borderWidth: 1, borderColor: 'transparent', borderRadius: 14, paddingHorizontal: 14, fontFamily: F.sans, fontSize: 16, color: C.ink, backgroundColor: C.white },
  error: { fontFamily: F.sans, fontSize: 13, lineHeight: 18, color: C.clay },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignItems: 'center' },
  fields: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
})
