import { useEffect, useState } from 'react'
import { Linking, StyleSheet, View } from 'react-native'
import { Flower2, X } from 'lucide-react-native'
import { center, row, T, Tap, useTheme } from '../ui'
import { WindCompass, WindDetails } from '../Wind'
import { windReading } from '../weather/wind'
import type { Place, Settings } from '../types'
import { coordinates, type Camera } from './map'
import {
  fetchAirQuality,
  fetchWind,
  fetchPollen,
  pollenReportUrl,
  type AirQuality,
  type Wind,
  type Pollen,
} from './conditions'

type Readings = { air?: AirQuality | null; wind?: Wind | null; pollen?: Pollen | null }
type Reading = keyof Readings
const categories = [
  [50, 'Good', '#40BB83'],
  [100, 'Moderate', '#F1C044'],
  [150, 'Unhealthy for sensitive groups', '#F89440'],
  [200, 'Unhealthy', '#E95357'],
  [300, 'Very unhealthy', '#AD66C8'],
  [Infinity, 'Hazardous', '#963A61'],
] as const

function risk(value: Pollen) {
  const risks = [value.treeRisk, value.grassRisk, value.weedRisk].filter(Boolean)
  return (
    ['Very High', 'High', 'Moderate', 'Low', 'None'].find((level) =>
      risks.some((r) => r?.toLowerCase() === level.toLowerCase()),
    ) ?? 'Details'
  )
}

function useReadings(lat: number, lon: number, active: boolean, revision: number) {
  const [data, setData] = useState<Readings>({})
  useEffect(() => {
    if (!active) return
    const controller = new AbortController()
    const { signal } = controller
    const point = { lat, lon }
    function update(key: Reading, value: Readings[Reading]) {
      if (!signal.aborted) setData((previous) => ({ ...previous, [key]: value }))
    }
    function load() {
      void fetchAirQuality(point, signal).then(
        (value) => update('air', value),
        () => update('air', null),
      )
      void fetchWind(point, signal).then(
        (value) => update('wind', value),
        () => update('wind', null),
      )
      void fetchPollen(point, signal).then(
        (value) => update('pollen', value),
        () => update('pollen', null),
      )
    }
    setData({})
    const start = setTimeout(load, 450)
    const refresh = setInterval(load, 900000)
    return () => {
      clearTimeout(start)
      clearInterval(refresh)
      controller.abort()
    }
  }, [lat, lon, active, revision])
  return data
}

type Props = {
  unit: Settings['unit']
  point: Camera
  place: Place
  active: boolean
  revision: number
  atHome: boolean
}
export function MapReadings({ unit, point, place, active, revision, atHome }: Props) {
  const c = useTheme()
  const { lat, lon } = coordinates(point)
  const [open, setOpen] = useState<Reading>()
  const [retry, setRetry] = useState(0)
  const data = useReadings(+lat.toFixed(4), +lon.toFixed(4), active, revision + retry)
  const { air, wind, pollen } = data
  const aqi = air?.aqi == null ? null : Math.round(air.aqi)
  const category = aqi == null ? null : categories.find(([max]) => aqi <= max)
  const windInfo = windReading(wind?.speed, wind?.direction, unit)
  const unavailable = (reading: Readings[Reading]) => (reading === undefined ? '…' : '—')
  const source =
    open === 'air'
      ? 'CAMS via Open-Meteo'
      : open === 'wind'
        ? 'NOAA GFS via Open-Meteo'
        : 'Ambee via Pollen Monitor'
  const selected = open && data[open]
  const time =
    selected &&
    new Date(selected.time).toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      timeZone: place.timezone || 'UTC',
      timeZoneName: 'short',
    })
  const where = atHome ? place.name : lat.toFixed(2) + '°, ' + lon.toFixed(2) + '°'
  function cell(
    id: Reading,
    title: string,
    value: string,
    icon: React.ReactNode,
    label = title + ' ' + value,
  ) {
    return (
      <Tap
        label={label}
        key={id}
        expanded={open === id}
        selected={open === id}
        onPress={() => setOpen(open === id ? undefined : id)}
        style={[center, styles.cell, { backgroundColor: open === id ? c.tint : c.soft }]}
      >
        <View style={[row, center, { gap: 4, width: '100%' }]}>
          {id === 'wind' && icon}
          <View style={[center, { gap: 3, flexShrink: 1 }]}>
            <T kind="tiny" color={c.muted}>
              {title}
            </T>
            <View style={[row, center, { gap: 5 }]}>
              {id !== 'wind' && icon}
              <T
                kind="main"
                numberOfLines={1}
                adjustsFontSizeToFit
                style={{ fontSize: 16, flexShrink: 1 }}
              >
                {value}
              </T>
            </View>
          </View>
        </View>
      </Tap>
    )
  }
  return (
    <View style={styles.panel}>
      <View style={[row, { gap: 6 }]}>
        {cell(
          'air',
          'Air quality',
          aqi === null ? unavailable(air) : 'AQI ' + aqi,
          <View style={[styles.dot, { backgroundColor: category?.[2] || c.muted }]} />,
        )}
        {cell(
          'wind',
          'Wind',
          wind ? windInfo.value : unavailable(wind),
          <WindCompass reading={windInfo} size={36} />,
          wind === undefined ? 'Checking wind' : windInfo.label,
        )}
        {cell(
          'pollen',
          'Pollen',
          pollen ? risk(pollen) : unavailable(pollen),
          <Flower2 size={17} color={c.accent} />,
        )}
      </View>
      {open && (
        <View style={{ paddingLeft: 4, paddingRight: 42, paddingTop: 9, gap: 3 }}>
          <Tap
            label="Close map details"
            onPress={() => setOpen(undefined)}
            style={[center, { position: 'absolute', right: -5, top: 0 }]}
          >
            <X color={c.ink} size={19} />
          </Tap>
          <T kind="label">
            {open === 'pollen' && pollen
              ? pollen.city +
                ' · ' +
                (unit === 'F'
                  ? Math.round(pollen.miles) + ' mi'
                  : Math.round(pollen.miles * 1.609) + ' km') +
                ' away · Forecast'
              : where}
          </T>
          {selected === undefined ? (
            <T kind="small">Checking conditions…</T>
          ) : !selected ? (
            <>
              <T kind="small">
                {open === 'pollen'
                  ? unit === 'F'
                    ? 'No fresh pollen forecast within 30 miles.'
                    : 'No fresh pollen forecast within 48 km.'
                  : 'Reading unavailable for this point.'}
              </T>
              <View style={[row, { gap: 18 }]}>
                <Tap label="Retry readings" style={center} onPress={() => setRetry((n) => n + 1)}>
                  <T kind="label" color={c.accent}>
                    Retry
                  </T>
                </Tap>
                {open === 'pollen' && (
                  <Tap
                    label="Open external pollen report"
                    style={center}
                    onPress={() => void Linking.openURL(pollenReportUrl({ lat, lon }))}
                  >
                    <T kind="label" color={c.accent}>
                      Pollen report ↗
                    </T>
                  </Tap>
                )}
              </View>
            </>
          ) : (
            <>
              {open === 'air' && air && (
                <T kind="small">
                  {category?.[1] ?? 'AQI unavailable'}
                  {air.pm25 != null ? ' · PM2.5 ' + air.pm25 + ' µg/m³' : ''}
                </T>
              )}
              {open === 'wind' && wind && <WindDetails reading={windInfo} />}
              {open === 'pollen' && pollen && (
                <T kind="small">
                  Tree {pollen.tree ?? '—'} · Grass {pollen.grass ?? '—'} · Weed{' '}
                  {pollen.weed ?? '—'} grains/m³
                </T>
              )}
              <T kind="tiny" color={c.muted}>
                {time} · {source}
              </T>
            </>
          )}
        </View>
      )}
    </View>
  )
}
const styles = StyleSheet.create({
  cell: { flex: 1, minHeight: 55, paddingHorizontal: 4, borderRadius: 14, gap: 3 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  panel: { paddingHorizontal: 14, paddingTop: 10, paddingBottom: 2 },
})
