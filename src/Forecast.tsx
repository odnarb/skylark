import React, { useId, useState } from 'react'
import {
  ActivityIndicator,
  Image,
  RefreshControl,
  ScrollView,
  useWindowDimensions,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import {
  ArrowLeft,
  ChevronRight,
  CloudOff,
  CloudRain,
  Droplet,
  Eye,
  Gauge,
  RefreshCw,
  Thermometer,
} from 'lucide-react-native'
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg'
import type { Day, Hour, Place, Settings, Weather } from './types'
import {
  Action,
  center,
  clock,
  PlaceBar,
  prettyDay,
  row,
  Rule,
  spread,
  T,
  Tap,
  temp,
  useTheme,
  type PlaceActions,
} from './ui'
import { Glyph } from './Glyph'
import { DaySky, SunMoon } from './SunMoon'
import { WindDetails } from './Wind'
import { wind, windReading } from './weather/wind'

type Unit = Settings['unit']
type ForecastProps = PlaceActions & {
  weather?: Weather
  loading: boolean
  error: boolean
  unit: Unit
  refresh: () => void
  openHours: (i: number) => void
}
const chance = (amount: number | null) => (amount == null ? '—' : amount + '%')
const conditionLabels = {
  clear: 'Clear',
  partly: 'Partly cloudy',
  cloudy: 'Cloudy',
  fog: 'Fog',
  rain: 'Rain',
  snow: 'Snow',
  sleet: 'Wintry mix',
  storm: 'Thunderstorms',
}
const description = (h: Hour) =>
  h.condition === 'clear' && h.isDay ? 'Sunny' : conditionLabels[h.condition]
function displayHours(w: Weather) {
  return w.hours.slice(0, 24).map((h, i) =>
    i === 0 && Date.parse(h.time) <= Date.parse(w.updatedAt)
      ? {
          ...h,
          temp: w.current.temp,
          condition: w.current.condition,
          isDay: w.current.isDay,
          wind: w.current.wind ?? h.wind,
          now: true,
        }
      : { ...h, now: false },
  )
}

export function Hours({
  w,
  unit,
  back,
  start,
  stale,
}: {
  w: Weather
  unit: Unit
  back: () => void
  start: number
  stale: boolean
}) {
  const c = useTheme()
  const hours = displayHours(w)
  return (
    <View style={{ flex: 1, paddingHorizontal: 16 }}>
      <View style={[row, { gap: 6, marginLeft: -8, minHeight: 64 }]}>
        <Tap label="Back to today" onPress={back} style={center}>
          <ArrowLeft color={c.ink} />
        </Tap>
        <T kind="title">{hours.length} hours</T>
      </View>
      {stale && (
        <T kind="small" color={c.muted} style={{ marginBottom: 14 }}>
          Saved forecast · {new Date(w.updatedAt).toLocaleString('en-US', { timeZone: w.timezone })}
        </T>
      )}
      <View style={[spread, { paddingHorizontal: 10, marginBottom: 12 }]}>
        <T color={c.muted} kind="small" style={{ width: '27%' }}>
          Time
        </T>
        <T color={c.muted} kind="small" style={{ width: '32%' }}>
          Forecast
        </T>
        <T color={c.muted} kind="small" style={{ width: '17%', textAlign: 'right' }}>
          Precip.
        </T>
        <T color={c.muted} kind="small" style={{ width: '24%', textAlign: 'right' }}>
          Wind
        </T>
      </View>
      <Rule />
      <ScrollView
        contentOffset={{ x: 0, y: Math.max(start - 2, 0) * 66 }}
        contentContainerStyle={{ paddingBottom: 30 }}
      >
        {hours.map((h, i) => {
          const time = h.now && !stale ? 'Now' : clock(h.time, w.timezone)
          return (
            <View
              key={h.time}
              accessible
              accessibilityLabel={[
                time,
                description(h),
                temp(h.temp, unit),
                chance(h.precip) + ' precipitation',
                wind(h.wind, unit),
              ].join(', ')}
              style={[
                row,
                {
                  paddingHorizontal: 10,
                  minHeight: 66,
                  backgroundColor: i === start ? c.tint : undefined,
                  borderRadius: 14,
                },
              ]}
            >
              <T kind="label" style={{ width: '27%' }}>
                {time}
              </T>
              <View style={[row, { width: '32%', gap: 5 }]}>
                <Glyph condition={h.condition} day={h.isDay} size={32} />
                <T kind="main">{temp(h.temp, unit)}</T>
              </View>
              <T color={c.accent} kind="label" style={{ width: '17%', textAlign: 'right' }}>
                {chance(h.precip)}
              </T>
              <T color={c.muted} kind="small" style={{ width: '24%', textAlign: 'right' }}>
                {wind(h.wind, unit)}
              </T>
            </View>
          )
        })}
      </ScrollView>
    </View>
  )
}

function Range({ day, now, min, max }: { day: Day; now?: number; min: number; max: number }) {
  const c = useTheme()
  const id = 'temp' + useId().replace(/[^a-z0-9]/gi, '')
  const span = max - min || 1
  const left = ((day.low - min) / span) * 100
  const right = ((max - day.high) / span) * 100
  const dot = now != null ? Math.max(0, Math.min(100, ((now - min) / span) * 100)) : null
  return (
    <View style={{ height: 8, flex: 1, backgroundColor: c.soft, borderRadius: 5 }}>
      <View
        style={{
          position: 'absolute',
          top: 0,
          bottom: 0,
          left: `${left}%`,
          right: `${right}%`,
          minWidth: 8,
        }}
      >
        <Svg width="100%" height={8}>
          <Defs>
            <LinearGradient id={id} x1="0" x2="100%" y1="0" y2="0">
              <Stop offset="0%" stopColor="#74CFFF" />
              <Stop offset="35%" stopColor="#9CDBDD" />
              <Stop offset="76%" stopColor="#F6D046" />
              <Stop offset="100%" stopColor="#FFBF0A" />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height={8} rx={4} fill={'url(#' + id + ')'} />
        </Svg>
      </View>
      {dot != null && (
        <View
          style={{
            position: 'absolute',
            left: `${dot}%`,
            marginLeft: -6,
            marginTop: -2,
            height: 12,
            width: 12,
            borderRadius: 6,
            backgroundColor: c.paper,
            borderWidth: 2,
            borderColor: '#EFAE08',
          }}
        />
      )}
    </View>
  )
}

function Daily({
  w,
  unit,
  stale,
  place,
}: {
  w: Weather
  unit: Unit
  stale: boolean
  place: Place
}) {
  const [selected, setSelected] = useState('')
  const c = useTheme()
  const min = Math.min(w.current.temp, ...w.days.map((d) => d.low))
  const max = Math.max(w.current.temp, ...w.days.map((d) => d.high))
  return (
    <>
      <T kind="title" style={{ marginTop: 12, marginBottom: 4 }}>
        {w.days.length}-day forecast
      </T>
      {w.days.map((day, i) => {
        const expanded = selected === day.date
        const label = i === 0 && !stale ? 'Today' : prettyDay(day.date)
        return (
          <View key={day.date}>
            <Tap
              label={[
                prettyDay(day.date, true),
                day.summary,
                'low ' + temp(day.low, unit),
                'high ' + temp(day.high, unit),
              ].join(', ')}
              expanded={expanded}
              style={[row, { minHeight: 49, gap: 8 }]}
              onPress={() => setSelected(expanded ? '' : day.date)}
            >
              <T kind="main" style={{ width: '20%' }} numberOfLines={1} adjustsFontSizeToFit>
                {label}
              </T>
              <Glyph condition={day.condition} size={35} />
              <T
                color={c.muted}
                style={{ width: 42, textAlign: 'right' }}
                adjustsFontSizeToFit
                numberOfLines={1}
              >
                {temp(day.low, unit)}
              </T>
              <Range min={min} max={max} now={i ? undefined : w.current.temp} day={day} />
              <T
                kind="main"
                style={{ width: 42, textAlign: 'right' }}
                adjustsFontSizeToFit
                numberOfLines={1}
              >
                {temp(day.high, unit)}
              </T>
            </Tap>
            {expanded && (
              <View
                style={{
                  backgroundColor: c.soft,
                  borderRadius: 16,
                  padding: 16,
                  marginVertical: 6,
                  gap: 10,
                }}
              >
                <T kind="main">{prettyDay(day.date, true)}</T>
                <T>
                  {day.summary}
                  {day.precip != null
                    ? '  ·  ' + chance(day.precip) + ' chance of precipitation'
                    : ''}
                </T>
                <DaySky
                  place={place}
                  date={day.date}
                  zone={w.timezone}
                  now={i === 0 && !stale ? Date.now() : undefined}
                />
                <T kind="small" color={c.muted}>
                  {day.source}
                </T>
              </View>
            )}
          </View>
        )
      })}
    </>
  )
}

function CurrentStats({ w, unit, stale }: { w: Weather; unit: Unit; stale: boolean }) {
  const c = useTheme()
  const { fontScale } = useWindowDimensions()
  const conditions = w.current
  const { windDegrees, visibilityMeters, pressureHpa, dewPoint } = conditions
  const reading = windReading(conditions.wind, windDegrees, unit)
  const distance =
    visibilityMeters == null ? null : visibilityMeters / (unit === 'F' ? 1609.344 : 1000)
  const visibility =
    distance == null
      ? null
      : (distance < 0.1 && distance > 0 ? '<0.1' : Math.round(distance * 10) / 10) +
        (unit === 'F' ? ' mi' : ' km')
  const pressure =
    pressureHpa == null
      ? null
      : unit === 'F'
        ? (pressureHpa / 33.86389).toFixed(2) + ' inHg'
        : Math.round(pressureHpa) + ' hPa'
  const stats = [
    [
      Thermometer,
      'Feels like',
      conditions.feelsLike == null ? null : temp(conditions.feelsLike, unit),
    ],
    [Droplet, 'Humidity', chance(conditions.humidity)],
    [CloudRain, 'Precipitation', chance(conditions.precip)],
    [Thermometer, 'Dew point', dewPoint == null ? null : temp(dewPoint, unit)],
    [Eye, 'Visibility', visibility],
    [Gauge, 'Pressure', pressure],
  ] as const
  return (
    <View style={{ paddingVertical: 16, paddingHorizontal: 4, gap: 14 }}>
      <T kind="title">{stale ? 'Saved conditions' : 'Current conditions'}</T>
      <WindDetails reading={reading} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 14 }}>
        {stats.map(
          ([Icon, name, value]) =>
            value != null && (
              <View
                key={name}
                accessible
                style={{
                  flexBasis: '33.33%',
                  flexGrow: 1,
                  minWidth: 110 * fontScale,
                  maxWidth: '100%',
                  gap: 4,
                }}
              >
                <View style={[row, { gap: 4 }]}>
                  <Icon size={15} color={c.muted} />
                  <T kind="small" color={c.muted} style={{ flexShrink: 1 }}>
                    {name}
                  </T>
                </View>
                <T kind="main">{value}</T>
              </View>
            ),
        )}
      </View>
      <T kind="small" color={c.muted}>
        {conditions.source} · {clock(conditions.time, w.timezone, true)}
      </T>
    </View>
  )
}

function Sheet({
  w,
  place,
  unit,
  openHours,
  refresh,
  stale,
}: {
  w: Weather
  place: Place
  unit: Unit
  openHours: (i: number) => void
  refresh: () => void
  stale: boolean
}) {
  const c = useTheme()
  const { fontScale } = useWindowDimensions()
  const [width, setWidth] = useState(0)
  const hours = displayHours(w)
  const perPage = Math.min(6, Math.max(3, Math.floor(width / (51 * Math.max(1, fontScale)))))
  const size = width ? width / perPage : 58
  return (
    <>
      <View style={[spread, { gap: 4, paddingHorizontal: 4 }]}>
        <T kind="title" style={{ flexShrink: 1 }}>
          Hourly forecast
        </T>
        <Tap label="View hourly forecast" onPress={() => openHours(0)} style={[row, { gap: 1 }]}>
          <T kind="label" color={c.accent} style={{ fontSize: 15 }}>
            {hours.length} hours
          </T>
          <ChevronRight size={18} color={c.accent} strokeWidth={3} />
        </Tap>
      </View>
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ marginBottom: 12 }}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          snapToInterval={size}
          decelerationRate="fast"
          nestedScrollEnabled
        >
          {hours.map((h, i) => {
            const label = h.now && !stale ? 'Now' : clock(h.time, w.timezone)
            return (
              <Tap
                key={h.time}
                label={[label, description(h), temp(h.temp, unit)].join(', ')}
                onPress={() => openHours(i)}
                style={[
                  center,
                  {
                    width: size,
                    minHeight: 100,
                    paddingVertical: 7,
                    gap: 5,
                    borderRadius: 18,
                    backgroundColor: i === 0 ? c.tint : undefined,
                  },
                ]}
              >
                <T kind="label" adjustsFontSizeToFit numberOfLines={1}>
                  {label}
                </T>
                <Glyph condition={h.condition} size={39} day={h.isDay} />
                <T kind="title" style={{ fontSize: 20 }}>
                  {temp(h.temp, unit)}
                </T>
              </Tap>
            )
          })}
        </ScrollView>
      </View>
      <Rule />
      <View style={{ paddingHorizontal: 4 }}>
        <Daily w={w} unit={unit} stale={stale} place={place} />
      </View>
      <Rule />
      <CurrentStats w={w} unit={unit} stale={stale} />
      <Rule />
      <SunMoon place={place} zone={w.timezone} />
      <Rule />
      <View style={{ padding: 6, marginTop: 16, gap: 12 }}>
        <Tap label="Refresh weather" onPress={refresh} style={[row, { gap: 8 }]}>
          <RefreshCw size={17} color={c.accent} />
          <T kind="label" color={c.accent}>
            Updated {clock(w.updatedAt, w.timezone, true)} · Refresh
          </T>
        </Tap>
        <T kind="small" color={c.muted} style={{ lineHeight: 21 }}>
          Hourly data from NWS and NOAA GFS when available. Daily data from{' '}
          {w.days[0]?.source === 'NOAA GFS'
            ? 'NOAA GFS via Open-Meteo.'
            : 'the available NWS hours.'}{' '}
          Times are local to this place.
        </T>
      </View>
    </>
  )
}

export function Forecast({
  weather: w,
  loading,
  error,
  unit,
  refresh,
  openHours,
  ...actions
}: ForecastProps) {
  const c = useTheme()
  const { top } = useSafeAreaInsets()
  const { width: screen, height: screenHeight } = useWindowDimensions()
  const [width, setWidth] = useState(Math.min(screen, 540))
  const [reportBottom, setReportBottom] = useState(178)
  const compact = width < 365
  const overlap = 32
  // AppFrame already reserves the status bar. Include it in the same
  // compact height budget so the hourly forecast stays in place.
  const target = Math.min(Math.min(screenHeight * 0.39, 420) - top, width * 0.83)
  const header = Math.max(reportBottom + 96, Math.round(target))
  // The ridge is halfway down the poster and the river is 28% farther down.
  // Crop foreground first, preserving the valley and clear sky behind the text.
  const ridge = reportBottom + 8
  const artHeight = Math.round(Math.min(width * 0.95, (header - ridge) / 0.28))
  const sky = Math.max(0, header + overlap - artHeight, Math.ceil(ridge - artHeight / 2))
  const source = c.dark ? require('../assets/night.png') : require('../assets/day.png')
  const stale = !!w && (error || Date.now() - Date.parse(w.updatedAt) > 45 * 60000)
  const current = w?.current
  const today = w?.days[0]
  return (
    <ScrollView
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      refreshControl={
        <RefreshControl
          enabled={!loading}
          refreshing={loading && !!w}
          onRefresh={refresh}
          colors={[c.accent]}
        />
      }
    >
      <View style={{ height: header + overlap, backgroundColor: c.sky, overflow: 'hidden' }}>
        {sky > 0 && (
          <Image
            source={source}
            fadeDuration={0}
            resizeMode="stretch"
            style={{
              position: 'absolute',
              width: '100%',
              // Sample at most the first 10% so the moon cannot repeat above the city.
              height: Math.max(artHeight, sky * 10),
              top: sky - Math.max(artHeight, sky * 10),
              transform: [{ scaleY: -1 }],
            }}
          />
        )}
        <Image
          source={source}
          fadeDuration={0}
          resizeMode="stretch"
          style={{ position: 'absolute', width: '100%', height: artHeight, top: sky }}
        />
        <PlaceBar {...actions} />
        <View
          style={{ paddingHorizontal: 22, marginTop: -3 }}
          onLayout={({ nativeEvent: { layout } }) => {
            if (current && today) setReportBottom(Math.ceil(layout.y + layout.height))
          }}
        >
          {current && today ? (
            <>
              <T
                kind="display"
                numberOfLines={1}
                adjustsFontSizeToFit
                maxFontSizeMultiplier={1.06}
                style={{
                  fontSize: compact ? 70 : 80,
                  letterSpacing: -2.8,
                  lineHeight: compact ? 72 : 82,
                  width: '59%',
                  marginLeft: -3,
                }}
              >
                {temp(current.temp, unit)}
              </T>
              <T
                kind="title"
                numberOfLines={1}
                adjustsFontSizeToFit
                maxFontSizeMultiplier={1.25}
                style={{ fontSize: compact ? 21 : 23, width: '65%', marginBottom: 1 }}
              >
                {current.label}
              </T>
              <T
                kind="label"
                numberOfLines={1}
                adjustsFontSizeToFit
                maxFontSizeMultiplier={1.25}
                style={{ fontSize: compact ? 13 : 14.5, width: '75%' }}
              >
                H {temp(today.high, unit)} L {temp(today.low, unit)}
                {current.feelsLike != null
                  ? '   ·   Feels like ' + temp(current.feelsLike, unit)
                  : ''}
              </T>
            </>
          ) : (
            <T kind="title" style={{ marginTop: 22, width: '60%' }}>
              {loading ? 'Checking the sky…' : 'Weather unavailable'}
            </T>
          )}
        </View>
      </View>
      <View
        style={{
          backgroundColor: c.paper,
          borderTopLeftRadius: 26,
          borderTopRightRadius: 26,
          marginTop: -overlap,
          paddingTop: 4,
          paddingHorizontal: 16,
          paddingBottom: 34,
          minHeight: 330,
        }}
      >
        {stale && w && (
          <Tap label="Retry forecast" onPress={refresh} style={[row, { gap: 7 }]}>
            <RefreshCw color={c.accent} size={17} />
            <T kind="small" color={c.accent} style={{ flex: 1 }}>
              Saved forecast ·{' '}
              {new Date(w.updatedAt).toLocaleString('en-US', {
                timeZone: w.timezone,
                month: 'short',
                day: 'numeric',
                hour: 'numeric',
                minute: '2-digit',
              })}{' '}
              · Retry
            </T>
          </Tap>
        )}
        {w ? (
          <Sheet
            w={w}
            place={actions.place}
            unit={unit}
            refresh={refresh}
            openHours={openHours}
            stale={stale}
          />
        ) : loading ? (
          <View style={{ gap: 18, paddingTop: 22 }}>
            <T kind="title">Hourly forecast</T>
            <View style={spread}>
              {Array.from({ length: 6 }, (_, i) => (
                <View
                  key={i}
                  style={{ width: '15%', height: 98, borderRadius: 19, backgroundColor: c.soft }}
                />
              ))}
            </View>
            <Rule />
            <View style={row}>
              <ActivityIndicator color={c.accent} />
              <T style={{ marginLeft: 10 }} color={c.muted}>
                Loading forecast…
              </T>
            </View>
          </View>
        ) : (
          <View style={[center, { paddingVertical: 42, paddingHorizontal: 16, gap: 14 }]}>
            <CloudOff size={32} color={c.muted} />
            <T kind="title">Couldn’t load the forecast</T>
            <T color={c.muted} style={{ textAlign: 'center' }}>
              Check your connection or try a different place.
            </T>
            <Action label="Try again" onPress={refresh} />
          </View>
        )}
        {!w && !loading && actions.place.timezone && (
          <SunMoon place={actions.place} zone={actions.place.timezone} />
        )}
      </View>
    </ScrollView>
  )
}
