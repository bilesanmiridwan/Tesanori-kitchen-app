import { router } from 'expo-router'
import type { ReactNode } from 'react'
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useStore } from '../state/store'
import { Body, Button, C, F, Title } from './kit'

const STEPS = ['Room', 'Design', 'Quote'] as const

function Header({ step }: { step?: (typeof STEPS)[number] }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, minHeight: 56, borderBottomWidth: 1, borderColor: C.line, backgroundColor: C.paper }}>
      <Pressable accessibilityRole="link" accessibilityLabel="TESANORI Kitchen, home" onPress={() => router.dismissTo('/')} style={{ minHeight: 44, justifyContent: 'center' }}>
        <Text style={{ fontFamily: F.serif, fontSize: 20, textTransform: 'uppercase', color: C.ink }}>Tesanori Kitchen</Text>
      </Pressable>
      {step ? (
        <View style={{ flexDirection: 'row', gap: 12 }} accessibilityLabel={`Step ${STEPS.indexOf(step) + 1} of 3: ${step}`}>
          {STEPS.map((s) => (
            <Text key={s} style={{ fontFamily: s === step ? F.bold : F.sans, fontSize: 13, color: s === step ? C.ink : C.soft }}>{s}</Text>
          ))}
        </View>
      ) : null}
    </View>
  )
}

/** Drawing on top with controls beneath on a phone; side by side on a tablet or computer. */
export function Workspace({ step, canvas, children, footer }: { step: (typeof STEPS)[number]; canvas: ReactNode; children: ReactNode; footer: ReactNode }) {
  const inset = useSafeAreaInsets()
  const { width, height } = useWindowDimensions()
  const wide = width >= 860
  const { saveFailed } = useStore()
  return (
    <View style={{ flex: 1, backgroundColor: C.paper, paddingTop: inset.top }}>
      <Header step={step} />
      {saveFailed ? <View style={{ padding: 12, backgroundColor: C.sand }}><Body size={14}>This device is not saving your design. It will be lost if you close the app.</Body></View> : null}
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, flexDirection: wide ? 'row' : 'column' }}>
        <View style={wide ? { flex: 1.5 } : { height: Math.round(height * 0.45) }}>{canvas}</View>
        <View style={[{ flex: 1, backgroundColor: C.paper }, wide ? { borderLeftWidth: 1, borderColor: C.line, maxWidth: 480 } : { borderTopWidth: 1, borderColor: C.line }]}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, gap: 24, paddingBottom: 32 }}>{children}</ScrollView>
          <View style={{ padding: 14, paddingBottom: Math.max(14, inset.bottom), borderTopWidth: 1, borderColor: C.line, backgroundColor: C.paper }}>{footer}</View>
        </View>
      </KeyboardAvoidingView>
    </View>
  )
}

export function Page({ step, children }: { step?: (typeof STEPS)[number]; children: ReactNode }) {
  const inset = useSafeAreaInsets()
  return (
    <View style={{ flex: 1, backgroundColor: C.paper, paddingTop: inset.top }}>
      <Header step={step} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, paddingTop: 32, paddingBottom: inset.bottom + 48, gap: 24, width: '100%', maxWidth: 680, alignSelf: 'center' }}>{children}</ScrollView>
      </KeyboardAvoidingView>
    </View>
  )
}

export function Missing() {
  const { ready } = useStore()
  if (!ready) return <View style={{ flex: 1, backgroundColor: C.paper }} />
  return (
    <Page>
      <Title>This kitchen is not on this device</Title>
      <Body tone="soft">Designs are kept on the phone or browser they were made on.</Body>
      <Button label="Back to start" onPress={() => router.dismissTo('/')} />
    </Page>
  )
}
