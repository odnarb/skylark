import { useState } from 'react'
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { ChartNoAxesCombined, RefreshCw } from 'lucide-react-native'
import Svg, { Circle, Line, Path } from 'react-native-svg'
import type { History } from './types'
import { light, night, prettyDay } from './ui'

type Props = {
  history?: History
  loading: boolean
  error: boolean
  unit: 'F' | 'C'
  dark: boolean
  refresh: () => void
  timezone: string
  cachedAt?: number
}

type Colors = typeof light & { amber: string }
type Reading = { date: string; predicted: number; observed: number; difference: number }
const day = 86400000

// The service supplies calendar dates at the station, not instants on the handset.
function dateLabel(date: string) {
  return new Date(date + 'T00:00:00Z').toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  })
}

function delta(value: number) {
  return (value > 0 ? '+' : value < 0 ? '−' : '') + Math.abs(value) + '°'
}

function Plot({
  rows,
  colors,
  focus,
  choose,
}: {
  rows: Reading[]
  colors: Colors
  focus?: Reading
  choose: (date: string) => void
}) {
  const [width, setWidth] = useState(0)
  const values = rows.flatMap((r) => [r.observed, r.predicted])
  const low = Math.floor(Math.min(...values))
  const high = Math.ceil(Math.max(...values))
  const step = Math.max(1, Math.ceil((high - low) / 3))
  const top = Math.ceil((low + high + step * 3) / 2)
  const levels = [top, top - step, top - step * 2, top - step * 3]
  const first = Date.parse(rows[0].date)
  const count = (Date.parse(rows[rows.length - 1].date) - first) / day + 1
  const x = (r: Reading) => (((Date.parse(r.date) - first) / day + 0.5) * width) / count
  const y = (value: number) => 11 + ((top - value) / step) * 42
  // Leave gaps when a day's station samples were too sparse for comparison.
  const path = (key: 'predicted' | 'observed') =>
    rows
      .map((r, i) => {
        const join = i > 0 && Date.parse(r.date) - Date.parse(rows[i - 1].date) === day
        return `${join ? 'L' : 'M'}${x(r)} ${y(r[key])}`
      })
      .join(' ')

  return (
    <>
      <View style={s.legend}>
        {(['predicted', 'observed'] as const).map((key) => {
          const predicted = key === 'predicted'
          const color = predicted ? colors.amber : colors.accent
          return (
            <View key={key} style={s.symbol}>
              <Svg width={30} height={14}>
                <Line
                  x1={0}
                  y1={7}
                  x2={30}
                  y2={7}
                  stroke={color}
                  strokeWidth={2}
                  strokeDasharray={predicted ? '4 3' : undefined}
                />
                <Circle
                  cx={15}
                  cy={7}
                  r={4}
                  stroke={color}
                  strokeWidth={2}
                  fill={predicted ? colors.paper : color}
                />
              </Svg>
              <Text style={[s.label, { color: colors.ink }]}>
                {predicted ? 'Predicted' : 'Observed'}
                {focus ? ' ' + focus[key] + '°' : ''}
              </Text>
            </View>
          )
        })}
      </View>
      <View style={s.plot} importantForAccessibility="no-hide-descendants">
        <View style={s.axis}>
          {levels.map((v) => (
            <Text key={v} style={[s.tick, { color: colors.muted }]}>
              {v}°
            </Text>
          ))}
        </View>
        <View style={s.grow} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
          {width > 0 && (
            <Svg width={width} height={148}>
              {levels.map((v) => (
                <Line key={v} x1={0} x2={width} y1={y(v)} y2={y(v)} stroke={colors.line} />
              ))}
              {focus && (
                <Line
                  x1={x(focus)}
                  x2={x(focus)}
                  y1={0}
                  y2={148}
                  stroke={colors.accent}
                  opacity={0.35}
                />
              )}
              <Path
                d={path('predicted')}
                fill="none"
                stroke={colors.amber}
                strokeWidth={2.2}
                strokeDasharray="5 5"
                strokeLinejoin="round"
              />
              <Path
                d={path('observed')}
                fill="none"
                stroke={colors.accent}
                strokeWidth={2.6}
                strokeLinejoin="round"
              />
              {rows.map((r) => (
                <Circle
                  key={r.date}
                  cx={x(r)}
                  cy={y(r.predicted)}
                  r={r.difference ? 4.5 : 7}
                  stroke={colors.amber}
                  strokeWidth={2.1}
                  fill={colors.paper}
                />
              ))}
              {rows.map((r) => (
                <Circle key={r.date} cx={x(r)} cy={y(r.observed)} r={4} fill={colors.accent} />
              ))}
            </Svg>
          )}
          {rows.map((r) => (
            <Pressable
              key={r.date}
              accessible={false}
              onPress={() => choose(r.date)}
              style={[s.column, { width: width / count, left: x(r) - width / count / 2 }]}
            >
              <Text style={[s.tick, { color: r === focus ? colors.accent : colors.muted }]}>
                {prettyDay(r.date)}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>
    </>
  )
}

export function HistoryScreen({
  history,
  loading,
  error,
  unit,
  dark,
  refresh,
  timezone,
  cachedAt,
}: Props) {
  const c = { ...(dark ? night : light), amber: dark ? '#FFC86B' : '#A8580A' }
  const [high, setHigh] = useState(true)
  const [selected, setSelected] = useState('')
  const choose = (date: string) => setSelected((previous) => (previous === date ? '' : date))
  const convert = (f: number) => (unit === 'F' ? f : Math.round(((f - 32) * 50) / 9) / 10)
  const rows = (history?.rows ?? [])
    .map((r) => {
      const predicted = convert(high ? r.predictedHigh : r.predictedLow)
      const observed = convert(high ? r.observedHigh : r.observedLow)
      return {
        date: r.date,
        predicted,
        observed,
        difference: Math.round((observed - predicted) * 10) / 10,
      }
    })
    .sort((a, b) => a.date.localeCompare(b.date))
  const focus = rows.find((r) => r.date === selected)
  const mae = rows.reduce((sum, r) => sum + Math.abs(r.difference), 0) / Math.max(rows.length, 1)
  const saved =
    cachedAt &&
    new Date(cachedAt).toLocaleString('en-US', {
      timeZone: timezone,
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    })
  const ink = { color: c.ink }
  const muted = { color: c.muted }
  return (
    <ScrollView
      style={[s.grow, { backgroundColor: c.paper }]}
      contentContainerStyle={s.body}
      refreshControl={
        <RefreshControl
          refreshing={loading && !!rows.length}
          onRefresh={refresh}
          colors={[c.accent]}
          progressBackgroundColor={c.paper}
        />
      }
    >
      {!rows.length ? (
        <View style={s.empty}>
          {loading ? (
            <ActivityIndicator color={c.accent} size="large" />
          ) : (
            <ChartNoAxesCombined color={c.accent} size={34} />
          )}
          <Text style={[s.heading, s.center, ink]}>
            {loading
              ? 'Comparing temperatures…'
              : error
                ? 'Couldn’t load history'
                : 'No matching days yet'}
          </Text>
          {!loading && (
            <>
              <Text style={[s.bodyText, s.center, muted]}>
                {error
                  ? 'Check your connection and try again.'
                  : 'We need a full day of forecasts and enough readings from a nearby weather station. Try another location or check back later.'}
              </Text>
              <Pressable onPress={refresh} accessibilityRole="button" style={s.retry}>
                <RefreshCw color={c.accent} size={18} />
                <Text style={[s.label, { color: c.accent }]}>Try again</Text>
              </Pressable>
            </>
          )}
        </View>
      ) : (
        <>
          {error && (
            <Pressable accessibilityRole="button" onPress={refresh} style={s.retry}>
              <Text style={[s.label, { color: c.accent }]}>
                Couldn’t refresh. Showing saved readings. Try again
              </Text>
            </Pressable>
          )}
          <View style={s.summary}>
            <View>
              <Text style={[s.heading, ink]} accessibilityRole="header">
                Average error
              </Text>
              <Text style={[s.bodyText, muted]}>
                <Text style={[s.value, ink]}>
                  {mae.toFixed(1)}°{unit}
                </Text>{' '}
                over {rows.length} {rows.length === 1 ? 'day' : 'days'}
              </Text>
            </View>
            <View
              style={[s.toggle, { borderColor: c.line }]}
              accessibilityRole="radiogroup"
              accessibilityLabel="Temperature comparison"
            >
              {[true, false].map((isHigh) => (
                <Pressable
                  key={String(isHigh)}
                  onPress={() => setHigh(isHigh)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: high === isHigh }}
                  style={({ pressed }) => [
                    s.choice,
                    (high === isHigh || pressed) && { backgroundColor: c.tint },
                  ]}
                >
                  <Text style={[s.value, { color: high === isHigh ? c.accent : c.muted }]}>
                    {isHigh ? 'Highs' : 'Lows'}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
          <Plot rows={rows} colors={c} focus={focus} choose={choose} />
          <View style={[s.row, { borderColor: c.line }]}>
            {['Day', 'Predicted', 'Observed', 'Diff.'].map((v, i) => (
              <Text key={v} style={[s.label, muted, i ? s.number : s.date]}>
                {v}
              </Text>
            ))}
          </View>
          {rows
            .slice()
            .reverse()
            .map((r) => (
              <Pressable
                key={r.date}
                onPress={() => choose(r.date)}
                accessibilityRole="button"
                accessibilityState={{ selected: r === focus }}
                accessibilityLabel={`${dateLabel(r.date)}, predicted ${r.predicted}°${unit}, observed ${r.observed}°${unit}, difference ${delta(r.difference)}${unit}`}
                style={({ pressed }) => [
                  s.row,
                  { borderColor: c.line },
                  (pressed || r === focus) && { backgroundColor: c.tint },
                ]}
              >
                <Text style={[s.value, s.date, ink]}>{dateLabel(r.date)}</Text>
                <Text style={[s.value, s.number, muted]}>{r.predicted}°</Text>
                <Text style={[s.value, s.number, ink]}>{r.observed}°</Text>
                <Text
                  style={[
                    s.value,
                    s.number,
                    { color: r.difference > 0 ? c.amber : r.difference < 0 ? c.accent : c.muted },
                  ]}
                >
                  {delta(r.difference)}
                  {unit}
                </Text>
              </Pressable>
            ))}
          <Text style={[s.bodyText, muted, s.explanation]}>
            A plus sign means warmer than predicted. Average error measures the size of each difference,
            regardless of sign.
          </Text>
          <Text style={[s.value, ink]}>NWS station {history?.station}</Text>
          <Text style={[s.bodyText, muted]}>{history?.source} via Open-Meteo</Text>
          <Text style={[s.bodyText, muted, s.method]}>
            Each hourly GFS prediction was made 24 hours ahead. We compare each local day’s forecast high
            and low with the highest and lowest readings at the station. We skip days with too few
            samples.
          </Text>
          {!!saved && <Text style={[s.label, muted]}>Saved {saved}</Text>}
        </>
      )}
    </ScrollView>
  )
}

const s = StyleSheet.create({
  grow: { flex: 1 },
  body: { flexGrow: 1, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 36 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, paddingHorizontal: 16 },
  center: { textAlign: 'center' },
  retry: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48 },
  heading: { fontFamily: 'Heavy', fontSize: 21, letterSpacing: -0.5 },
  label: { fontFamily: 'Bold', fontSize: 13 },
  value: { fontFamily: 'Bold', fontSize: 15, fontVariant: ['tabular-nums'] },
  bodyText: { fontFamily: 'Regular', fontSize: 14, lineHeight: 21 },
  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 10,
  },
  toggle: { flexDirection: 'row', borderWidth: 1, borderRadius: 25 },
  choice: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
    minWidth: 66,
    paddingHorizontal: 12,
    borderRadius: 24,
  },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: 24,
    marginBottom: 12,
  },
  symbol: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  plot: { flexDirection: 'row', height: 174, gap: 8, marginBottom: 12 },
  axis: { height: 148, justifyContent: 'space-between', alignItems: 'flex-end', minWidth: 29 },
  tick: { fontFamily: 'Medium', fontSize: 12, lineHeight: 22 },
  column: { position: 'absolute', top: 0, bottom: 0, alignItems: 'center', justifyContent: 'flex-end' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    minHeight: 48,
    marginHorizontal: -6,
    paddingHorizontal: 6,
  },
  date: { flex: 0.85 },
  number: { flex: 1, textAlign: 'right' },
  explanation: { marginTop: 12, marginBottom: 22 },
  method: { marginTop: 8, marginBottom: 12 },
})
