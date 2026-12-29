import { memo } from 'react'
import Svg, { Path, Polygon, Polyline, Text as SvgText } from 'react-native-svg'
import { outlinePath, type Drawing } from '../core/drawing'
import { F } from './kit'

export const DrawingView = memo(function DrawingView({ drawing, label }: { drawing: Drawing; label: string }) {
  const { shapes, box } = drawing
  return (
    <Svg width="100%" height="100%" viewBox={`${box.x} ${box.y} ${box.width} ${box.height}`} preserveAspectRatio="xMidYMid meet" accessibilityLabel={label} pointerEvents="none">
      {shapes.map((s, i) => {
        if (s.t === 'text')
          return (
            <SvgText key={i} x={s.x} y={s.y + s.size * 0.35} fontSize={s.size} fill={s.fill} textAnchor="middle" fontFamily={s.bold ? F.bold : F.medium} transform={s.rotate ? `rotate(${s.rotate} ${s.x} ${s.y})` : undefined}>
              {s.text}
            </SvgText>
          )
        if (s.touch) return null
        if (s.holes?.length) return <Path key={i} d={outlinePath(s)} fillRule="evenodd" fill={s.fill ?? 'none'} stroke={s.stroke} strokeWidth={s.stroke ? (s.sw ?? 5) : 0} strokeLinejoin="round" opacity={s.opacity} />
        const Part = s.open ? Polyline : Polygon
        return <Part key={i} points={s.pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')} fill={s.open ? 'none' : (s.fill ?? 'none')} stroke={s.stroke} strokeWidth={s.stroke ? (s.sw ?? 5) : 0} strokeDasharray={s.dash} opacity={s.opacity} strokeLinejoin="round" />
      })}
    </Svg>
  )
})
