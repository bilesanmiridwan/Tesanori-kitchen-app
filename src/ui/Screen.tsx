import { router } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Animated, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, useWindowDimensions, View, type GestureResponderEvent } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useStore } from '../state/store'
import { Icon, type IconName } from './Icon'
import { Body, Button, C, F, IconButton, Title } from './kit'

const pad = Platform.OS === 'ios' ? 'padding' : undefined

function goBack() {
  if (router.canGoBack()) router.back()
  else router.replace('/')
}

/** Back on the left, the name in the middle, the way forward on the right. */
function TopBar({ title, light, next, onBack = goBack }: { title: string; light?: boolean; next?: ReactNode; onBack?: () => void }) {
  return (
    <View style={{ minHeight: 56, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, gap: 8 }}>
      <View style={{ flex: 1, alignItems: 'flex-start' }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onBack} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Icon name="back" color={light ? C.paper : C.ink} /></Pressable>
      </View>
      <Text role="heading" aria-level={1} numberOfLines={1} style={{ flexShrink: 1, fontFamily: F.serif, fontSize: 23, lineHeight: 28, color: light ? C.paper : C.ink }}>{title}</Text>
      <View style={{ flex: 1, alignItems: 'flex-end' }}>{next}</View>
    </View>
  )
}

export interface Tool<T extends string> {
  key: T
  label: string
  icon: IconName
  badge?: number
}
interface WorkspaceProps<T extends string> {
  title: string
  onBack?: () => void
  next: { label: string; onPress: () => void }
  canvas: ReactNode
  /** Small controls that float over the bottom of the drawing. */
  floating?: ReactNode
  message?: string
  onMessageDone?: () => void
  tools?: Tool<T>[]
  tool?: T
  onTool?: (tool: T) => void
  /** Changing this opens the sheet and starts it at the top. */
  panel: string
  /** Puts the sheet away on a phone, to give the drawing the space. */
  away?: boolean
  children: ReactNode
}

/** The working screens: the drawing fills the phone, tools sit under the thumb and open a sheet that can be dragged. */
export function Workspace<T extends string>({ title, onBack, next, canvas, floating, message, onMessageDone, tools, tool, onTool, panel, away, children }: WorkspaceProps<T>) {
  const inset = useSafeAreaInsets()
  const wide = useWindowDimensions().width >= 860
  const { saveFailed } = useStore()
  const [body, setBody] = useState(0)
  const [sheet, setSheet] = useState({ level: 1, panel })
  // A new panel always shows, even when the sheet was put away.
  const level = sheet.panel === panel ? sheet.level : Math.max(1, sheet.level)
  const setLevel = (to: number) => setSheet({ level: to, panel })
  const choose = (key: T) => {
    if (key === tool) return setLevel(level ? 0 : 1)
    onTool?.(key)
  }
  const bar = tools ? (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', backgroundColor: C.paper, borderTopWidth: wide ? 0 : 1, borderBottomWidth: wide ? 1 : 0, borderColor: C.stone, paddingBottom: wide ? 0 : inset.bottom }}>
      {tools.map((t) => {
        const on = t.key === tool && (wide || level > 0)
        return (
          <Pressable key={t.key} accessibilityRole="tab" accessibilityLabel={t.badge ? `${t.label}, ${t.badge} to look at` : t.label} accessibilityState={{ selected: on }} aria-selected={on} onPress={() => (wide ? onTool?.(t.key) : choose(t.key))} style={{ flex: 1, minHeight: 60, alignItems: 'center', justifyContent: 'center', gap: 3 }}>
            <View>
              <Icon name={t.icon} color={on ? C.terracotta : C.soft} />
              {t.badge ? <View style={{ position: 'absolute', top: -5, right: -11, minWidth: 17, height: 17, borderRadius: 9, backgroundColor: C.terracotta, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontFamily: F.bold, fontSize: 11, color: C.white }}>{t.badge}</Text></View> : null}
            </View>
            <Text style={{ fontFamily: on ? F.bold : F.medium, fontSize: 11, color: on ? C.terracotta : C.soft }}>{t.label}</Text>
          </Pressable>
        )
      })}
    </View>
  ) : null
  const content = <ScrollView key={panel} style={{ flex: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, paddingTop: wide ? 20 : 4, gap: 20, paddingBottom: 28 + (tools ? 0 : inset.bottom) }}>{children}</ScrollView>
  return (
    <KeyboardAvoidingView behavior={pad} style={{ flex: 1, flexDirection: wide ? 'row' : 'column', backgroundColor: C.green, userSelect: 'none' } as object}>
      <StatusBar style="light" />
      <View style={{ flex: 1, paddingTop: inset.top }} onLayout={(e) => setBody(e.nativeEvent.layout.height - inset.top - 56)}>
        <TopBar light title={title} onBack={onBack} next={<Button small label={next.label} onPress={next.onPress} />} />
        {saveFailed ? <View style={{ padding: 12, backgroundColor: C.peach }}><Body size={13}>This device is not saving your design. It will be lost if you close the app.</Body></View> : null}
        <View style={{ flex: 1 }}>
          <View style={{ flex: 1, padding: 6 }}>{canvas}</View>
          {floating ? <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 12, paddingBottom: 10 }}>{floating}</View> : null}
          {message ? <Toast key={message} text={message} onDone={onMessageDone} /> : null}
        </View>
        {wide ? null : <Drawer level={away ? 0 : level} onLevel={setLevel} room={body - (tools ? 60 + inset.bottom : 0)}>{content}</Drawer>}
        {wide ? null : bar}
      </View>
      {wide ? <View style={{ width: 400, paddingTop: inset.top, backgroundColor: C.paper }}>{bar}{content}</View> : null}
    </KeyboardAvoidingView>
  )
}

/** A sheet with three resting places: away, half and tall. */
function Drawer({ level, onLevel, room, children }: { level: number; onLevel: (level: number) => void; room: number; children: ReactNode }) {
  const stops = [0, Math.round(room * 0.44), Math.round(room * 0.76)]
  const [size] = useState(() => new Animated.Value(0))
  const hold = useRef<{ y: number; from: number; now: number } | null>(null)
  const rest = Math.max(0, stops[level]!)
  const settle = (to: number) => Animated.timing(size, { toValue: to, duration: 240, useNativeDriver: false }).start()
  useEffect(() => {
    const move = Animated.timing(size, { toValue: rest, duration: 240, useNativeDriver: false })
    move.start()
    return () => move.stop()
  }, [rest, size])
  const release = () => {
    const held = hold.current
    hold.current = null
    if (!held) return
    const moved = held.now - held.from
    const nearest = stops.reduce((best, s, i) => (Math.abs(s - held.now) < Math.abs(stops[best]! - held.now) ? i : best), 0)
    // A tap steps the sheet; a short flick still counts as one step.
    const to = Math.abs(moved) < 6 ? (level === 1 ? 2 : 1) : nearest === level && Math.abs(moved) > 40 ? Math.max(0, Math.min(2, level + Math.sign(moved))) : nearest
    if (to === level) settle(rest)
    else onLevel(to)
  }
  return (
    <View style={{ backgroundColor: C.paper, borderTopLeftRadius: 24, borderTopRightRadius: 24, overflow: 'hidden' }}>
      <View
        testID="sheet-handle"
        accessible
        accessibilityRole="button"
        accessibilityLabel={level === 2 ? 'Make the panel smaller' : level ? 'Make the panel larger' : 'Open the panel'}
        accessibilityActions={[{ name: 'activate' }]}
        onAccessibilityAction={() => onLevel(level === 1 ? 2 : 1)}
        style={{ height: 28, alignItems: 'center', justifyContent: 'center', touchAction: 'none', cursor: 'grab' } as object}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={(e: GestureResponderEvent) => { hold.current = { y: e.nativeEvent.pageY, from: rest, now: rest } }}
        onResponderMove={(e: GestureResponderEvent) => {
          const held = hold.current
          if (!held) return
          held.now = Math.max(0, Math.min(stops[2]!, held.from + held.y - e.nativeEvent.pageY))
          size.setValue(held.now)
        }}
        onResponderRelease={release}
        onResponderTerminate={release}
      >
        <View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: '#b9b6aa' }} />
      </View>
      <Animated.View style={{ height: size, overflow: 'hidden' }}>{level ? children : null}</Animated.View>
    </View>
  )
}

function Toast({ text, onDone }: { text: string; onDone?: () => void }) {
  useEffect(() => {
    const timer = setTimeout(() => onDone?.(), 6000)
    return () => clearTimeout(timer)
  }, [onDone])
  return (
    <Pressable accessibilityRole="alert" accessibilityLabel={text} onPress={onDone} style={{ position: 'absolute', left: 14, right: 14, top: 6, backgroundColor: C.forest, borderRadius: 16, padding: 14 }}>
      <Body tone="light" size={14}>{text}</Body>
    </Pressable>
  )
}

/** A pushed screen with a form. The footer stays under the thumb. */
export function Page({ title, footer, view, children }: { title: string; footer?: ReactNode; /** Which part of the page is on. A new one starts at the top. */ view?: string; children: ReactNode }) {
  const inset = useSafeAreaInsets()
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null)
  useEffect(() => scroll.current?.scrollTo({ y: 0, animated: false }), [view])
  return (
    <KeyboardAvoidingView behavior={pad} style={{ flex: 1, backgroundColor: C.paper, paddingTop: inset.top }}>
      <StatusBar style="dark" />
      <TopBar title={title} />
      <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={{ width: '100%', maxWidth: 640, alignSelf: 'center', padding: 16, paddingTop: 6, paddingBottom: 32, gap: 24 }}>{children}</ScrollView>
      {footer ? <View style={{ borderTopWidth: 1, borderColor: C.stone, padding: 12, paddingBottom: Math.max(12, inset.bottom) }}><View style={{ width: '100%', maxWidth: 616, alignSelf: 'center', gap: 10 }}>{footer}</View></View> : null}
    </KeyboardAvoidingView>
  )
}

/** One of the main tabs, with a large title that scrolls away. */
export function TabPage({ title, end, children }: { title: string; end?: ReactNode; children: ReactNode }) {
  const inset = useSafeAreaInsets()
  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.paper }} contentContainerStyle={{ width: '100%', maxWidth: 980, alignSelf: 'center', paddingTop: inset.top + 10, paddingHorizontal: 16, paddingBottom: 100, gap: 20 }}>
      <StatusBar style="dark" />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 62 }}>
        <Title size={42}>{title}</Title>
        {end}
      </View>
      {children}
    </ScrollView>
  )
}

/** A small sheet over the current screen, for a short list of actions. */
export function Popup({ title, open, onClose, children }: { title: string; open: boolean; onClose: () => void; children: ReactNode }) {
  const inset = useSafeAreaInsets()
  const { height } = useWindowDimensions()
  // On the web a fade-out never ends if the next screen covers this one first, so take it away at once.
  if (Platform.OS === 'web' && !open) return null
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={pad} style={{ flex: 1, justifyContent: 'flex-end', alignItems: 'center' }}>
        <Pressable accessibilityLabel="Close" accessibilityRole="button" onPress={onClose} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(20,31,20,0.55)' }} />
        <View style={{ width: '100%', maxWidth: 560, backgroundColor: C.paper, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 16, paddingBottom: Math.max(20, inset.bottom + 8), gap: 16 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 4 }}><Title level={2}>{title}</Title><IconButton icon="close" label="Close" onPress={onClose} /></View>
          <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: height * 0.7, flexGrow: 0 }} contentContainerStyle={{ gap: 16, paddingBottom: 4 }}>{children}</ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  )
}

export function Missing() {
  const { ready } = useStore()
  if (!ready) return <View style={{ flex: 1, backgroundColor: C.green }} />
  return (
    <Page title="Kitchen not found" footer={<Button label="See your kitchens" onPress={() => router.replace('/')} />}>
      <Body tone="soft">This kitchen is not on this device. Designs are kept on the phone or browser they were made on.</Body>
    </Page>
  )
}
