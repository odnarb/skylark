import React, { useEffect, useMemo, useState } from 'react'
import { AppState, View } from 'react-native'
import Svg, { Circle, Path } from 'react-native-svg'
import { Glyph } from './Glyph'
import type { Place } from './types'
import { clock, prettyDay, row, spread, T, useTheme } from './ui'
import { dayKey } from './weather/forecast'
import { lunarPhase, skyEvents } from './weather/astronomy'

// Draw the changing illuminated fraction, with waxing on the right in
// the Northern Hemisphere. This is a phase diagram, independent of sky tilt.
function MoonDisk({ fraction, right }: { fraction: number; right: boolean }) {
  const c = useTheme()
  const radius = Math.abs(1 - 2 * fraction) * 16
  const edge = right ? 1 : 0
  const inner = fraction > 0.5 ? edge : 1 - edge
  return (
    <Svg width={40} height={40} viewBox="0 0 40 40" accessible={false}>
      <Circle cx={20} cy={20} r={16.5} fill="#253D59" stroke={c.muted} />
      <Path d={`M20 4 A16 16 0 0 ${edge} 20 36 A${radius} 16 0 0 ${inner} 20 4Z`} fill="#FFE4A1" />
    </Svg>
  )
}

function Event({ label, time, zone }: { label: string; time: number | null; zone: string }) {
  const c = useTheme()
  return (
    <View accessible style={{ flex: 1, gap: 2 }}>
      <T kind="small" color={c.muted}>
        {label}
      </T>
      <T kind="main">{time == null ? 'None' : clock(new Date(time).toISOString(), zone, true)}</T>
    </View>
  )
}

type Props = { place: Place; zone: string }

export function DaySky({ place, zone, date, now }: Props & { date: string; now?: number }) {
  const c = useTheme()
  const sky = useMemo(() => skyEvents(place, zone, date), [place, zone, date])
  const moon = lunarPhase(now ?? sky.midpoint)
  const mins = sky.daylightMinutes
  const daylight =
    sky.sunrise == null && sky.sunset == null
      ? mins
        ? 'Sun up all day'
        : 'Sun below the horizon all day'
      : Math.floor(mins / 60) + 'h ' + (mins % 60) + 'm of daylight'
  return (
    <View style={{ gap: 12 }}>
      <View style={[row, { gap: 10 }]}>
        <Glyph condition="clear" size={40} />
        <View style={{ flex: 1, gap: 6 }}>
          <T kind="label" color={c.accent}>
            {daylight}
          </T>
          <View style={[row, { gap: 8 }]}>
            <Event label="Sunrise" time={sky.sunrise} zone={zone} />
            <Event label="Sunset" time={sky.sunset} zone={zone} />
          </View>
        </View>
      </View>
      <View style={[row, { gap: 10 }]}>
        <MoonDisk fraction={moon.fraction} right={moon.waxing === place.lat >= 0} />
        <View style={{ flex: 1, gap: 6 }}>
          <T kind="label" color={c.accent}>
            {moon.name} · {Math.round(moon.fraction * 100)}% lit
          </T>
          <View style={[row, { gap: 8 }]}>
            <Event label="Moonrise" time={sky.moonrise} zone={zone} />
            <Event label="Moonset" time={sky.moonset} zone={zone} />
          </View>
        </View>
      </View>
    </View>
  )
}

export function SunMoon({ place, zone }: Props) {
  const c = useTheme()
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const check = () => setNow(Date.now())
    const timer = setInterval(check, 60_000)
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') check()
    })
    return () => {
      listener.remove()
      clearInterval(timer)
    }
  }, [])
  const date = dayKey(zone)(now)
  return (
    <View style={{ gap: 14, paddingHorizontal: 5, paddingVertical: 16 }}>
      <View style={[spread, { flexWrap: 'wrap', gap: 6 }]}>
        <T kind="title">Sun &amp; moon</T>
        <T kind="small" color={c.muted}>
          {prettyDay(date, true)}
        </T>
      </View>
      <DaySky place={place} zone={zone} date={date} now={now} />
      <T kind="small" color={c.muted}>
        Local times for {place.name} · Calculated with SunCalc
      </T>
    </View>
  )
}
