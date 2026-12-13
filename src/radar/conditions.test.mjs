import test from 'node:test'
import assert from 'node:assert/strict'
import { initialSettings } from '../storage/settings.ts'
import { fetchAirQuality, fetchPollen, fetchWind, pollenReportUrl } from './conditions.ts'

const [chicago] = initialSettings().places
const now = Date.parse('2026-12-12T17:29Z')
const time = Date.parse('2026-12-12T17:00Z') / 1000
const response = (data) => ({ ok: true, json: async () => data })

test('air quality uses the US index and preserves missing PM2.5 and genuine zeroes', async (t) => {
  t.mock.method(Date, 'now', () => now)
  const current = { time, us_aqi: 30, pm2_5: 1 }
  const get = t.mock.method(globalThis, 'fetch', async () => response({ current }))
  assert.deepEqual(await fetchAirQuality(chicago), {
    aqi: 30,
    pm25: 1,
    time: '2026-12-12T17:00:00.000Z',
  })
  const url = new URL(get.mock.calls[0].arguments[0])
  assert.equal(url.origin, 'https://air-quality-api.open-meteo.com')
  assert.equal(url.searchParams.get('current'), 'us_aqi,pm2_5')
  assert.equal(url.searchParams.get('latitude'), '41.8781')
  assert.equal(url.searchParams.get('longitude'), '-87.6298')
  current.pm2_5 = null
  current.us_aqi = 0
  const air = await fetchAirQuality(chicago)
  assert.equal(air.aqi, 0)
  assert.equal(air.pm25, null)
  current.us_aqi = -1
  await assert.rejects(fetchAirQuality(chicago), /Air quality unavailable/)
})

test('wind is GFS mph and direction from north, with calm or invalid directions left blank', async (t) => {
  t.mock.method(Date, 'now', () => now)
  const current = { time, wind_speed_10m: 6.9, wind_direction_10m: 306 }
  const get = t.mock.method(globalThis, 'fetch', async () => response({ current }))
  assert.deepEqual(await fetchWind(chicago), {
    speed: 6.9,
    direction: 306,
    time: '2026-12-12T17:00:00.000Z',
  })
  const { searchParams } = new URL(get.mock.calls[0].arguments[0])
  assert.equal(searchParams.get('models'), 'gfs_global')
  assert.equal(searchParams.get('current'), 'wind_speed_10m,wind_direction_10m')
  assert.equal(searchParams.get('wind_speed_unit'), 'mph')
  current.wind_direction_10m = 360
  assert.equal((await fetchWind(chicago)).direction, 0)
  current.wind_direction_10m = 361
  assert.equal((await fetchWind(chicago)).direction, null)
  current.wind_direction_10m = 225
  current.wind_speed_10m = 0
  assert.equal((await fetchWind(chicago)).direction, null)
  current.wind_speed_10m = null
  await assert.rejects(fetchWind(chicago), /Wind unavailable/)
})

test('stale model values, unavailable services and invalid points fail without fallback numbers', async (t) => {
  t.mock.method(Date, 'now', () => now)
  const get = t.mock.method(globalThis, 'fetch', async () =>
    response({ current: { time: time - 3 * 3600, us_aqi: 10 } }),
  )
  await assert.rejects(fetchAirQuality(chicago), /Current conditions unavailable/)
  get.mock.mockImplementation(async () => ({ ok: false, status: 503 }))
  await assert.rejects(fetchWind(chicago), /503/)
  await assert.rejects(fetchPollen({ lat: NaN, lon: 4 }), /Invalid map point/)
  assert.equal(get.mock.callCount(), 2)
})

test('switching layers cancels in-flight requests', async (t) => {
  const controller = new AbortController()
  const get = t.mock.method(globalThis, 'fetch', (_url, { signal }) =>
    new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(new Error('aborted')))),
  )
  const pending = fetchAirQuality(chicago, controller.signal)
  controller.abort()
  await assert.rejects(pending, /aborted/)
  await assert.rejects(fetchWind(chicago, controller.signal), /cancelled/)
  assert.equal(get.mock.callCount(), 1)
})

test('pollen uses the nearest supported city, its next hour, actual distance and provider risk', async (t) => {
  t.mock.method(Date, 'now', () => now)
  const root = 'https://www.pollenmonitor.dev/api/'
  const cities = [{ slug: 'evanston', name: 'Evanston' }, { slug: 'denver', name: 'Denver' }]
  const features = [
    { properties: { city: 'denver' }, geometry: { coordinates: [-104.99, 39.74] } },
    { properties: { city: 'evanston', tree: 99 }, geometry: { coordinates: [-87.6877, 42.0451] } },
  ]
  const row = {
    ts: '2026-12-12T18:00:00.000Z',
    tree: 6, grass: 0, weed: null,
    risk_tree: 'Low', risk_grass: 'None', risk_weed: 'None',
  }
  const forecast = {
    city: 'evanston',
    stale: false,
    rows: [{ ...row, ts: '2026-12-12T17:00:00.000Z', tree: 10 }, row],
  }
  const get = t.mock.method(globalThis, 'fetch', async (url) => {
    if (url === root + 'map-data?date=latest') return response({ features })
    if (url === root + 'cities') return response({ cities })
    assert.equal(url, root + 'forecast?city=evanston')
    return response(forecast)
  })
  const { miles, ...pollen } = await fetchPollen(chicago)
  assert.ok(Math.abs(miles - 11.92) < 0.01)
  assert.deepEqual(pollen, {
    city: 'Evanston',
    time: row.ts,
    tree: 6, grass: 0, weed: null,
    treeRisk: 'Low', grassRisk: 'None', weedRisk: null,
  })
  assert.equal(await fetchPollen({ lat: 40, lon: -90 }), null)
  assert.equal(get.mock.callCount(), 3)
  forecast.stale = true
  assert.equal(await fetchPollen(chicago), null)
  forecast.stale = false
  row.ts = '2026-12-12T19:00:00.000Z'
  assert.equal(await fetchPollen(chicago), null)
  assert.equal(pollenReportUrl(chicago), 'https://weather.com/forecast/allergy/l/41.8781,-87.6298')
})
