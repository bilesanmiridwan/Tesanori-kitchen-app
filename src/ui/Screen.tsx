import { router } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import type { ReactNode } from 'react'
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, useWindowDimensions, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useStore } from '../state/store'
import { Seal } from './Brand'
import { Body, Button, C, Caps, Title } from './kit'

const STEPS = ['Room', 'Design', 'Quote'] as const
type Step = (typeof STEPS)[number]

/** Sits on the green field, above the drawing. */
function Header({ step }: { step?: Step }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 10 }}>
      <Pressable accessibilityRole="link" accessibilityLabel="TESANORI Kitchen, home" onPress={() => router.dismissTo('/')}><Seal size={60} color={C.paper} /></Pressable>
      {step ? (
        <View style={{ flexDirection: 'row', gap: 18 }} accessible accessibilityLabel={`Step ${STEPS.indexOf(step) + 1} of 3: ${step}`}>
          {STEPS.map((s) => (
            <View key={s} style={{ borderBottomWidth: 1, borderColor: s === step ? C.paper : 'transparent', paddingBottom: 3 }}><Caps color={s === step ? C.paper : C.sage}>{s}</Caps></View>
          ))}
        </View>
      ) : null}
    </View>
  )
}

/** Drawing on green with controls beneath on a phone; side by side on a tablet or computer. */
export function Workspace({ step, canvas, tabs, panel, children, footer }: { step: Step; canvas: ReactNode; tabs?: ReactNode; /** Changing this starts the controls at the top again. */ panel?: string; children: ReactNode; footer: ReactNode }) {
  const inset = useSafeAreaInsets()
  const { width, height } = useWindowDimensions()
  const wide = width >= 860
  const { saveFailed } = useStore()
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, flexDirection: wide ? 'row' : 'column', backgroundColor: C.paper }}>
      <StatusBar style="light" />
      <View style={[{ backgroundColor: C.green, paddingTop: inset.top }, wide ? { flex: 1 } : { height: Math.round(height * 0.52) }]}>
        <Header step={step} />
        <View style={{ flex: 1 }}>{canvas}</View>
      </View>
      <View style={wide ? { width: 460, paddingTop: inset.top } : { flex: 1 }}>
        {saveFailed ? <View style={{ padding: 14, backgroundColor: C.peach }}><Body size={14}>This device is not saving your design. It will be lost if you close the app.</Body></View> : null}
        {tabs ? <View style={{ paddingHorizontal: 20, paddingTop: 6, borderBottomWidth: 1, borderColor: C.line }}>{tabs}</View> : null}
        <ScrollView key={panel} style={{ flex: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, paddingTop: 26, gap: 30, paddingBottom: 40 }}>{children}</ScrollView>
        <View style={{ padding: 14, paddingBottom: Math.max(14, inset.bottom), borderTopWidth: 1, borderColor: C.line, backgroundColor: C.paper }}>{footer}</View>
      </View>
    </KeyboardAvoidingView>
  )
}

/** A green opening band, then paper. */
export function Page({ step, hero, children }: { step?: Step; hero?: ReactNode; children: ReactNode }) {
  const inset = useSafeAreaInsets()
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: C.paper }}>
      <StatusBar style="light" />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: inset.bottom + 56 }}>
        <View style={{ backgroundColor: C.green, paddingTop: inset.top }}>
          <Header step={step} />
          <View style={{ width: '100%', maxWidth: 980, alignSelf: 'center', paddingHorizontal: 20, paddingTop: 26, paddingBottom: 26 }}>{hero}</View>
        </View>
        <View style={{ width: '100%', maxWidth: 680, alignSelf: 'center', padding: 20, paddingTop: 36, gap: 26 }}>{children}</View>
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

export function Missing() {
  const { ready } = useStore()
  if (!ready) return <View style={{ flex: 1, backgroundColor: C.green }} />
  return (
    <Page hero={<Title light center>This kitchen is not on this device</Title>}>
      <Body tone="soft" center>Designs are kept on the phone or browser they were made on.</Body>
      <Button label="Back to start" onPress={() => router.dismissTo('/')} />
    </Page>
  )
}
