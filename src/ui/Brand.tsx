import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { AccessibilityInfo, Animated, Easing, Image, Platform, Text, View } from 'react-native'
import Svg, { G, Path, Rect, Text as SvgText } from 'react-native-svg'
import { lineArt, type Drawing } from '../core/drawing'
import { DrawingView } from './DrawingView'
import { C, F } from './kit'

const native = Platform.OS !== 'web'

/** True until we know motion is welcome. */
function useStill() {
  const [still, setStill] = useState(true)
  useEffect(() => {
    let here = true
    AccessibilityInfo.isReduceMotionEnabled().then((v) => here && setStill(v)).catch(() => {})
    return () => {
      here = false
    }
  }, [])
  return still
}

/** Letters are placed one by one, so the ring looks the same on iPhone and the web. */
const RING = (() => {
  const letters = [...'TESANORI • SPACES THAT BELONG • ']
  const wide = (ch: string) => (ch === ' ' ? 0.42 : ch === 'I' ? 0.4 : ch === '•' ? 0.5 : 'ANOGH'.includes(ch) ? 0.82 : 0.7)
  const total = letters.reduce((sum, ch) => sum + wide(ch), 0)
  let at = 0
  return letters.map((ch) => {
    const angle = ((at + wide(ch) / 2) / total) * 360
    at += wide(ch)
    return { ch, angle }
  })
})()

/** The studio’s seal: its cube inside a slowly turning ring of words. */
export function Seal({ size = 64, color = C.ink }: { size?: number; color?: string }) {
  const still = useStill()
  const [turn] = useState(() => new Animated.Value(0))
  useEffect(() => {
    if (still) return
    const spin = Animated.loop(Animated.timing(turn, { toValue: 1, duration: 48000, easing: Easing.linear, useNativeDriver: native }))
    spin.start()
    return () => spin.stop()
  }, [still, turn])
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={{ position: 'absolute', width: size, height: size, transform: [{ rotate: turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }}>
        <Svg width={size} height={size} viewBox="0 0 100 100">
          {RING.map(({ ch, angle }, i) => (ch === ' ' ? null : <SvgText key={i} x={50} y={11} fontSize={9} fontFamily={F.bold} fill={color} textAnchor="middle" transform={`rotate(${angle.toFixed(1)} 50 50)`}>{ch}</SvgText>))}
        </Svg>
      </Animated.View>
      <Mark width={size * 0.44} />
    </View>
  )
}

export function Mark({ width }: { width: number }) {
  return <Image source={require('../../assets/mark.webp')} accessible={false} alt="" style={{ width, height: (width * 424) / 452 }} />
}

/** Four gables round one centre: the ornament from the website. */
export function Emblem({ size = 30, color = C.terracotta }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="-15 -15 30 30">
      <G fill="none" stroke={color} strokeWidth={1.05} strokeLinejoin="round">
        {[0, 90, 180, 270].map((a) => <Path key={a} d="M-3.2 -3.4 V-9.6 L0 -13.4 L3.2 -9.6 V-3.4" transform={`rotate(${a})`} />)}
        {[45, 135, 225, 315].map((a) => <Path key={a} d="M0 -4.6 V-8.2" transform={`rotate(${a})`} />)}
        <Rect x={-1.6} y={-1.6} width={3.2} height={3.2} transform="rotate(45)" />
      </G>
    </Svg>
  )
}

/** A drawing sheet: two corner marks round whatever is on it. */
export function Sheet({ children, color = C.paper, inset = 12 }: { children: ReactNode; color?: string; inset?: number }) {
  const corner = { position: 'absolute', width: 18, height: 18, borderColor: color, pointerEvents: 'none' } as const
  return (
    <View style={{ flex: 1 }}>
      {children}
      <View style={[corner, { top: inset, left: inset, borderTopWidth: 1, borderLeftWidth: 1 }]} />
      <View style={[corner, { bottom: inset, right: inset, borderBottomWidth: 1, borderRightWidth: 1 }]} />
    </View>
  )
}

/** “From line to light”: colour rises over the line drawing behind a single rule. */
export function LineToLight({ drawing, lit, field, ink, label }: { drawing: Drawing; lit: boolean; field: string; ink: string; label: string }) {
  const still = useStill()
  const [height, setHeight] = useState(0)
  const [rise] = useState(() => new Animated.Value(0))
  const lines = useMemo(() => lineArt(drawing, field, ink), [drawing, field, ink])
  useEffect(() => {
    const move = Animated.timing(rise, { toValue: lit ? 1 : 0, duration: still ? 0 : 1600, delay: still || !lit ? 0 : 500, easing: Easing.bezier(0.76, 0, 0.24, 1), useNativeDriver: false })
    move.start()
    return () => move.stop()
  }, [lit, rise, still])
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ flex: 1 }} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}><DrawingView drawing={lines} label="" /></View>
      <Animated.View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, overflow: 'hidden', backgroundColor: field, height: rise.interpolate({ inputRange: [0, 1], outputRange: [0, height] }) }}>
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height }}><DrawingView drawing={drawing} label="" /></View>
        <Animated.View style={{ height: 1, backgroundColor: ink, opacity: rise.interpolate({ inputRange: [0, 0.02, 0.97, 1], outputRange: [0, 1, 1, 0] }) }} />
      </Animated.View>
    </View>
  )
}

/** The name in tall serif capitals with the line written across it. */
export function Masthead({ rows, hand, size, color = C.ink }: { rows: string[]; hand: string; size: number; color?: string }) {
  return (
    <View role="heading" aria-level={1} accessibilityLabel={`${rows.join(' ')}. ${hand}`} style={{ alignSelf: 'center', alignItems: 'center', paddingBottom: size * 0.34 }}>
      {rows.map((row, i) => (
        <Text key={row} style={{ fontFamily: F.serif, fontSize: size, lineHeight: size * 1.05, marginTop: i ? size * -0.23 : 0, letterSpacing: size * -0.02, textTransform: 'uppercase', color }}>{row}</Text>
      ))}
      <View style={{ position: 'absolute', left: size * -0.6, right: size * -0.6, bottom: size * -0.02, alignItems: 'center' }}><Text style={{ fontFamily: F.hand, fontSize: size * 0.54, lineHeight: size * 0.72, color, transform: [{ rotate: '-7deg' }] }}>{hand}</Text></View>
    </View>
  )
}
