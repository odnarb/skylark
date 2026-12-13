import test from 'node:test'
import assert from 'node:assert/strict'
import { buildWeather, fahrenheit } from './forecast.ts'
import { compareDays } from './history.ts'
import { fetchHistory, fetchWeather } from './index.ts'

const HOUR = 3600000
const zone = 'America/Denver'
const now = Date.parse('2026-12-12T16:30:00Z')
const today = Date.parse('2026-12-12T07:00:00Z')
const entries = (n, fn) => Array.from({ length: n }, (_, i) => fn(i))
const hourly = entries(120, (i) => ({
  startTime: new Date(today + i * HOUR).toISOString(),
  shortForecast: 'Partly Sunny',
  temperature: 25 + (i % 24),
  temperatureUnit: 'F',
  probabilityOfPrecipitation: { value: 0 },
  windSpeed: '7 mph',
  isDaytime: i % 24 > 7 && i % 24 < 18,
}))
const station = {
  timestamp: '2026-12-12T15:55:00Z',
  stationId: 'KDEN',
  temperature: { value: 0, unitCode: 'wmoUnit:degC' },
  windSpeed: { value: 16, unitCode: 'wmoUnit:km_h-1' },
  windDirection: { value: 240, unitCode: 'wmoUnit:degree_(angle)' },
  dewpoint: { value: -4, unitCode: 'wmoUnit:degC' },
  barometricPressure: { value: 102300, unitCode: 'wmoUnit:Pa' },
  visibility: { value: 16093.44, unitCode: 'wmoUnit:m' },
  relativeHumidity: { value: 90.2 },
  windChill: { value: -5, unitCode: 'wmoUnit:degC' },
  textDescription: 'Freezing Rain',
}
const model = {
  timezone: zone,
  utc_offset_seconds: -7 * 3600,
  current: {
    time: now / 1000,
    temperature_2m: 34.6,
    weather_code: 3,
    is_day: 1,
    wind_direction_10m: 315,
    dew_point_2m: 19.2,
    pressure_msl: 1026.4,
    visibility: 24140,
  },
  daily: {
    time: entries(10, (i) => today / 1000 + i * 86400),
    temperature_2m_max: entries(10, (i) => 45 + i),
    temperature_2m_min: entries(10, (i) => 28 + i),
    precipitation_probability_max: entries(10, () => 41),
    weather_code: entries(10, () => 73),
  },
  hourly: {
    time: entries(72, (i) => today / 1000 + i * 3600),
    temperature_2m: entries(72, () => 42.5),
    precipitation_probability: entries(72, () => 17),
    weather_code: entries(72, () => 0),
    is_day: entries(72, () => 1),
  },
}

test('station readings and NWS hours take priority while NOAA GFS supplies ten days', () => {
  const w = buildWeather(model, hourly, station, zone, now)
  assert.deepEqual(w.current, {
    source: 'NWS · KDEN',
    time: station.timestamp,
    temp: 32,
    wind: 10,
    windDegrees: 240,
    dewPoint: 25,
    visibilityMeters: 16093.44,
    pressureHpa: 1023,
    humidity: 90,
    condition: 'sleet',
    label: 'Wintry mix',
    feelsLike: 23,
    isDay: true,
    precip: 0,
  })
  assert.equal(w.hours.length, 48)
  assert.equal(w.hours[0].time, hourly[9].startTime)
  assert.equal(w.hours[0].temp, 34)
  assert.equal(w.hours[0].condition, 'partly')
  assert.equal(w.days.length, 10)
  assert.equal(w.days[0].date, '2026-12-12')
  assert.equal(w.days[9].date, '2026-12-21')
  assert.equal(w.days[0].condition, 'snow')
})

test('null, bad quality and stale readings never become observations', () => {
  assert.equal(fahrenheit({ value: 10, unitCode: 'wmoUnit:degC', qualityControl: 'X' }), null)
  assert.equal(fahrenheit({ value: null, unitCode: 'wmoUnit:degC' }), null)
  const stale = { ...station, timestamp: '2026-12-12T09:30:00Z' }
  const w = buildWeather(model, [], stale, zone, now)
  assert.equal(w.current.source, 'NOAA GFS')
  assert.equal(w.current.temp, 35)
  assert.equal(w.current.windDegrees, 315)
  assert.equal(w.current.dewPoint, 19)
  assert.equal(w.current.pressureHpa, 1026.4)
  assert.equal(w.current.visibilityMeters, 24140)
  assert.equal(w.hours[0].precip, 17)
  assert.equal(w.current.feelsLike, null)
})

test('unusable station quantities stay missing instead of mixing in model readings', () => {
  const sample = {
    ...station,
    dewpoint: { ...station.dewpoint, qualityControl: 'X' },
    visibility: { value: 0, unitCode: 'wmoUnit:m' },
    barometricPressure: { value: 102300, unitCode: 'unknown' },
    windDirection: { ...station.windDirection, qualityControl: 'Z' },
  }
  const { current } = buildWeather(model, hourly, sample, zone, now)
  assert.equal(current.visibilityMeters, 0)
  assert.equal(current.pressureHpa, null)
  assert.equal(current.dewPoint, null)
  assert.equal(current.windDegrees, null)
})

test('NWS fallback uses remaining local hours and no synthetic temperatures', () => {
  const w = buildWeather(null, hourly.slice(0, -12), station, zone, now)
  assert.equal(w.days.length, 4)
  assert.equal(w.days[0].low, 34)
  assert.equal(w.days[1].low, 25)
  assert.equal(w.days[1].high, 48)
  assert.throws(() => buildWeather(null, [], null, zone, now))
})

function historyFixture(start, count) {
  const observations = entries(count, (i) => ({
    timestamp: new Date(start + i * HOUR).toISOString(),
    temperature: { value: i, unitCode: 'wmoUnit:degF' },
  }))
  const run = {
    hourly: {
      time: entries(count, (i) => start / 1000 + i * 3600),
      temperature_2m_previous_day1: entries(count, (i) => i - 2),
    },
  }
  return { observations, run }
}

test('compare only past local dates with sufficient readings and 24h model coverage', () => {
  const { observations, run } = historyFixture(today - 7 * 24 * HOUR, 8 * 24)
  observations.forEach((o, i) => {
    if (i >= 24 && i < 34) o.temperature.value = null
  })
  run.hourly.temperature_2m_previous_day1.fill(null, 48, 68)
  observations.push(...Array(50).fill(observations[35]))
  const comparisons = compareDays(observations, run, zone, now)
  assert.deepEqual(
    comparisons.map((r) => r.date),
    ['2026-12-11', '2026-12-10', '2026-12-09', '2026-12-08'],
  )
  assert.deepEqual(comparisons[0], {
    date: '2026-12-11',
    predictedHigh: 165,
    observedHigh: 167,
    predictedLow: 142,
    observedLow: 144,
  })
})

test('DST spring and autumn transitions keep all local extrema', () => {
  for (const [start, length] of [
    ['2026-03-08T07:00Z', 23],
    ['2026-11-01T06:00Z', 25],
  ]) {
    const ms = Date.parse(start)
    const { observations, run } = historyFixture(ms, length + 1)
    const rows = compareDays(observations, run, zone, ms + length * HOUR)
    assert.equal(rows.length, 1)
    assert.equal(rows[0].date, start.slice(0, 10))
    assert.equal(rows[0].observedHigh, length - 1)
    assert.equal(rows[0].predictedLow, -2)
  }
})

test('coordinate pins use NWS, and network failures still allow GFS-only forecasts', async (t) => {
  t.mock.method(Date, 'now', () => now)
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url) => {
    calls.push(url)
    if (url.startsWith('https://api.weather.gov/')) throw new Error('Offline')
    return { ok: true, json: async () => model }
  })
  const w = await fetchWeather({ lat: 39.74, lon: -104.99, country: 'ZZ' })
  assert.ok(calls.includes('https://api.weather.gov/points/39.7400,-104.9900'))
  assert.ok(
    calls.some((url) => url.includes('models=gfs_global') && url.includes('forecast_days=10')),
  )
  assert.equal(w.current.source, 'NOAA GFS')
  assert.equal(w.days.length, 10)
  const h = await fetchHistory({ country: 'GB' })
  assert.deepEqual(h.rows, [])
})

test('history follows station pagination and requests archived GFS at station coordinates', async (t) => {
  t.mock.method(Date, 'now', () => now)
  const { observations, run } = historyFixture(today - 2 * 24 * HOUR, 48)
  const root = 'https://api.weather.gov/'
  const stations = root + 'gridpoints/BOI/118,90/stations'
  const reports = root + 'stations/KDEN/observations'
  const locations = [
    { geometry: { coordinates: [-104.67, 39.86] }, properties: { stationIdentifier: 'KDEN' } },
  ]
  const recent = entries(500, (i) => ({ properties: observations[47 - (i % 24)] }))
  const responses = new Map([
    [
      root + 'points/39.7400,-104.9900',
      { properties: { timeZone: zone, observationStations: stations } },
    ],
    [stations, { features: locations }],
    [reports + '?limit=500', { features: recent, pagination: { next: reports + '?cursor=older' } }],
    [
      reports + '?cursor=older&limit=500',
      { features: observations.slice(0, 24).map((properties) => ({ properties })) },
    ],
  ])
  let archive
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url.startsWith('https://previous-runs-api.open-meteo.com/')) {
      archive = new URL(url)
      return { ok: true, json: async () => run }
    }
    return { ok: responses.has(url), json: async () => responses.get(url) }
  })
  const h = await fetchHistory({ lat: 39.74, lon: -104.99, country: 'ZZ' })
  assert.equal(h.station, 'KDEN')
  assert.deepEqual(
    h.rows.map((r) => r.date),
    ['2026-12-11', '2026-12-10'],
  )
  assert.equal(archive.searchParams.get('hourly'), 'temperature_2m_previous_day1')
  assert.equal(archive.searchParams.get('models'), 'gfs_global')
  assert.equal(Number(archive.searchParams.get('latitude')), 39.86)
  assert.equal(Number(archive.searchParams.get('longitude')), -104.67)
})
