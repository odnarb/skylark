import type { History, Place, Weather } from '../types.ts'
import { buildWeather, fahrenheit, type Model, type Observation, type Period } from './forecast.ts'
import { compareDays, type PreviousRun } from './history.ts'

const NWS = 'https://api.weather.gov/'
const DAY = 86400000
const HISTORY_SOURCE = 'NOAA GFS · 24 h ahead'
const optional = <T>(p: Promise<T>) => p.catch(() => null)
type Point = { timeZone: string; observationStations: string; forecastHourly: string }
type Station = { id: string; lon: number; lat: number }
type Features<T> = {
  features: { geometry: { coordinates: number[] }; properties: T }[]
  pagination?: { next?: string }
}

async function request<T>(url: string, nws = false, deadline = Infinity): Promise<T> {
  if (nws && !url.startsWith(NWS)) throw new Error('Invalid NWS link')
  const remaining = Math.min(9000, deadline - Date.now())
  if (remaining <= 0) throw new Error('Weather service timed out')
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), remaining)
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: nws
        ? { Accept: 'application/geo+json', 'User-Agent': 'SkylarkWeather-Android/1.0' }
        : {},
    })
    if (!response.ok) throw new Error(`Weather service returned ${response.status}`)
    return await response.json()
  } finally {
    clearTimeout(timeout)
  }
}

function coordinates(place: Pick<Place, 'lat' | 'lon'>) {
  return `latitude=${place.lat.toFixed(4)}&longitude=${place.lon.toFixed(4)}`
}

function forecast(place: Place) {
  return request<Model>(
    `https://api.open-meteo.com/v1/forecast?${coordinates(place)}` +
      '&models=gfs_global&temperature_unit=fahrenheit&wind_speed_unit=mph&timeformat=unixtime' +
      `&timezone=${encodeURIComponent(place.timezone || 'auto')}&forecast_days=10` +
      '&current=temperature_2m,apparent_temperature,is_day,relative_humidity_2m,weather_code,wind_speed_10m' +
      ',wind_direction_10m,dew_point_2m,visibility,pressure_msl' +
      '&hourly=temperature_2m,precipitation_probability,is_day,weather_code,wind_speed_10m' +
      '&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code',
  )
}

export function covered(place: Place) {
  // A manually saved pin may not have a country code yet.
  return !place.country || ['US', 'ZZ', 'VI', 'PR', 'GU', 'MP', 'AS'].includes(place.country)
}

async function pointFor(place: Place) {
  const url = `${NWS}points/${place.lat.toFixed(4)},${place.lon.toFixed(4)}`
  return (await request<{ properties: Point }>(url, true)).properties
}

async function nearby(point: Point, deadline?: number): Promise<Station[]> {
  const stations = await request<Features<{ stationIdentifier: string }>>(
    point.observationStations,
    true,
    deadline,
  )
  return stations.features
    .flatMap((f) => {
      const id = f.properties.stationIdentifier
      const [lon, lat] = f.geometry?.coordinates ?? []
      return id && Number.isFinite(lon) && Number.isFinite(lat) ? [{ id, lon, lat }] : []
    })
    .slice(0, 2)
}

function stationUrl(s: Station) {
  return `${NWS}stations/${encodeURIComponent(s.id)}/observations`
}

async function latest(point: Point, deadline: number): Promise<Observation | null> {
  for (const s of await nearby(point, deadline)) {
    // The newest sample often has a null temperature while NWS checks quality.
    const data = await optional(
      request<Features<Observation>>(`${stationUrl(s)}?limit=5`, true, deadline),
    )
    const observation = data?.features
      ?.map((f) => f.properties)
      .find((o) => {
        const age = Date.now() - Date.parse(o.timestamp)
        return age >= 0 && age < 2 * 3600000 && fahrenheit(o.temperature) !== null
      })
    if (observation) return { ...observation, stationId: s.id }
  }
  return null
}

export async function fetchWeather(place: Place): Promise<Weather> {
  // All NWS lookups share one time budget so a slow station doesn't hold
  // the model forecast hostage for several sequential network timeouts.
  const deadline = Date.now() + 9000
  const modelPromise = optional(forecast(place))
  const point = covered(place) ? await optional(pointFor(place)) : null
  const [model, hourly, observation] = await Promise.all([
    modelPromise,
    point
      ? optional(
          request<{ properties: { periods: Period[] } }>(point.forecastHourly, true, deadline),
        )
      : null,
    point ? optional(latest(point, deadline)) : null,
  ])
  return buildWeather(
    model,
    hourly?.properties?.periods ?? [],
    observation,
    model?.timezone || point?.timeZone || place.timezone || 'UTC',
    Date.now(),
  )
}

async function samples(s: Station, now: number) {
  const observations: Observation[] = []
  // Busy airport stations can exceed the NWS 500-result page size.
  let url = `${stationUrl(s)}?limit=500`
  for (let page = 0; page < 4; page++) {
    const data = await optional(request<Features<Observation>>(url, true))
    if (!data && observations.length) break
    if (!data) throw new Error('Station observations are unavailable')
    for (const { properties } of data.features) {
      observations.push({ timestamp: properties.timestamp, temperature: properties.temperature })
    }
    const next = data.pagination?.next
    const last = observations[observations.length - 1]
    if (!next || !last || data.features.length < 500 || Date.parse(last.timestamp) < now - 7 * DAY)
      break
    url = `${next}&limit=500`
  }
  return observations
}

export async function fetchHistory(place: Place): Promise<History> {
  const empty = { station: '', source: HISTORY_SOURCE, rows: [] }
  if (!covered(place)) return empty
  const point = await pointFor(place)
  const stations = await nearby(point)
  const now = Date.now()
  let failed = 0
  for (const s of stations) {
    // Use the same coordinates for the station and its model comparison.
    // Each model hour here was forecast 24 hours before the valid time.
    const pair = await optional(
      Promise.all([
        samples(s, now),
        request<PreviousRun>(
          `https://previous-runs-api.open-meteo.com/v1/forecast?${coordinates(s)}` +
            '&models=gfs_global&hourly=temperature_2m_previous_day1&timeformat=unixtime' +
            '&past_days=8&forecast_days=1&temperature_unit=fahrenheit',
        ),
      ]),
    )
    if (!pair) {
      failed++
      continue
    }
    const rows = compareDays(pair[0], pair[1], point.timeZone || place.timezone || 'UTC', now)
    if (rows.length) return { rows, station: s.id, source: HISTORY_SOURCE }
  }
  if (failed && failed === stations.length) throw new Error('History services are unavailable')
  return empty
}
