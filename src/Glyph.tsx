import React from 'react'
import Svg, { Circle, G, Path } from 'react-native-svg'
import type { Condition } from './types'
import { useTheme } from './ui'

const sun = '#FFBE06'
function SkyLight({ day }: { day: boolean }) {
  if (!day)
    return (
      <G>
        <Path d="M26 6a14 14 0 1 0 12 20A15 15 0 0 1 26 6Z" fill="#F6CE61" />
        <Path d="M33 6l1.4 4L39 12l-4.6 1.4L33 18l-1.6-4.6L27 12l4.4-2z" fill="#7EB6EB" />
      </G>
    )
  return (
    <G>
      <Circle cx={22} cy={22} r={10.5} fill={sun} />
      <Path
        d="M22 2v5m0 30v5M2 22h5m30 0h5M8 8l3.6 3.6M32.4 32.4L36 36M8 36l3.6-3.6M32.4 11.6L36 8"
        stroke={sun}
        strokeWidth={3.6}
        strokeLinecap="round"
      />
    </G>
  )
}

export function Glyph({
  condition,
  day = true,
  size = 40,
}: {
  condition: Condition
  day?: boolean
  size?: number
}) {
  const dark = useTheme().dark
  const partial = condition === 'partly'
  const wet = ['rain', 'sleet', 'snow', 'storm', 'fog'].includes(condition)
  const cloud = condition === 'storm' ? '#6588B4' : dark ? '#ACDBF8' : '#9BD7F5'
  return (
    <Svg viewBox="0 0 48 48" width={size} height={size} accessible={false}>
      {condition === 'clear' && (
        <G transform="translate(2 2)">
          <SkyLight day={day} />
        </G>
      )}
      {partial && (
        <G transform="translate(12 1) scale(0.79)">
          <SkyLight day={day} />
        </G>
      )}
      {condition === 'cloudy' && <Path d="M18 22a10 10 0 0 1 19-6a8 8 0 0 1 0 16H18Z" fill="#7EA9DA" />}
      {condition !== 'clear' && (
        <G
          transform={partial ? 'translate(1 14) scale(.88)' : wet ? 'translate(3 4)' : 'translate(2 11)'}
        >
          <Path
            d="M10 28C-1 28-2 11 9.5 11C12-2 30-2 33 11C45 11 46 28 34 28Z"
            fill={cloud}
            stroke={partial ? (dark ? '#253D59' : '#F4FCFF') : undefined}
            strokeWidth={1.3}
          />
        </G>
      )}
      {(condition === 'rain' || condition === 'sleet') && (
        <Path
          d="M15 35l-3 6m13-6l-4 9m14-9l-3 6"
          stroke="#3396EA"
          strokeLinecap="round"
          strokeWidth={3.3}
        />
      )}
      {condition === 'snow' && (
        <G fill="#55A9EA">
          <Circle cx={14} cy={38} r={2.8} />
          <Circle cx={24} cy={42} r={2.8} />
          <Circle cx={34} cy={38} r={2.8} />
        </G>
      )}
      {condition === 'fog' && (
        <Path d="M7 36h28m-20 6h26" stroke="#7EA9DA" strokeLinecap="round" strokeWidth={3} />
      )}
      {condition === 'storm' && <Path d="M26 22L15 36h8l-2 10 13-16h-8l4-8Z" fill={sun} />}
    </Svg>
  )
}
