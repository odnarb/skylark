import { View } from 'react-native'
import { Wind } from 'lucide-react-native'
import Svg, { Circle, G, Path } from 'react-native-svg'
import { row, T, useTheme } from './ui'
import type { windReading } from './weather/wind'

type Reading = ReturnType<typeof windReading>

export function WindCompass({ reading, size }: { reading: Reading; size: number }) {
  const c = useTheme()
  if (!reading.direction) return <Wind color={c.muted} size={Math.min(size, 24)} />
  const small = size < 48
  return (
    <Svg width={size} height={size} viewBox="0 0 72 72" accessible={false}>
      <Circle cx={36} cy={38} r={32} fill={c.tint} />
      <Path
        d="M24 8.34 A32 32 0 1 0 48 8.34"
        stroke={c.muted}
        strokeWidth={small ? 2.5 : 1.5}
        fill="none"
      />
      <G stroke={c.ink} strokeWidth={small ? 3.5 : 2.3} strokeLinecap="round" fill="none">
        {/* North stays fixed. Only the inner arrow rotates. */}
        <Path d="M31 13 V2 L41 13 V2" strokeLinejoin="round" />
        <Path d="M5 38h5 M62 38h5 M36 64v5" />
        {!small && <Path d="M14 16l2 2 M58 16l-2 2 M58 60l-2-2 M14 60l2-2" stroke={c.muted} />}
      </G>
      <G transform={`rotate(${reading.direction.heading} 36 38)`}>
        <Path d="M36 56V26" stroke={c.accent} strokeWidth={small ? 6 : 5} />
        <Circle cx={36} cy={56} r={4.5} fill={c.paper} stroke={c.accent} strokeWidth={3.5} />
        <Path d="M36 16L48 35L36 31L24 35Z" fill={c.accent} />
      </G>
    </Svg>
  )
}

export function WindDetails({ reading }: { reading: Reading }) {
  const c = useTheme()
  const { value, direction } = reading
  return (
    <View accessible accessibilityLabel={reading.label} style={[row, { gap: 12 }]}>
      <WindCompass reading={reading} size={68} />
      <View style={{ flex: 1, gap: 2 }}>
        <T kind="main">{value === '—' ? 'Wind unavailable' : 'Wind · ' + value}</T>
        {direction ? (
          <>
            <T kind="small" color={c.muted}>
              From {direction.from}
            </T>
            <T kind="label" color={c.accent}>
              To {direction.to}
            </T>
          </>
        ) : value !== '—' && value !== 'Calm' ? (
          <T kind="small" color={c.muted}>
            Direction unavailable
          </T>
        ) : null}
      </View>
    </View>
  )
}
