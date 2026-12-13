import type { Place } from '../types.ts'

type Point = Pick<Place, 'lat' | 'lon'>
// Model valid times are ISO UTC. PM2.5 is µg/m³, wind is mph FROM degrees
// clockwise from north, and pollen concentrations are grains/m³.
export type AirQuality = { aqi: number | null; pm25: number | null; time: string }
export type Wind = { speed: number; direction: number | null; time: string }
export type Pollen = {
  city: string
  miles: number
  time: string
  tree: number | null
  grass: number | null
  weed: number | null
  treeRisk: string | null
  grassRisk: string | null
  weedRisk: string | null
}

const HOUR = 3600000
const POLLEN = 'https://www.pollenmonitor.dev/api/'
const MAX_POLLEN_MILES = 30
const nonnegative = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null

function valid({ lat, lon }: Point) {
  return Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180
}

function coordinates(point: Point) {
  if (!valid(point)) throw new Error('Invalid map point')
  return [point.lat.toFixed(4), point.lon.toFixed(4)]
}

async function request<T>(url: string, signal?: AbortSignal): Promise<T> {
  if (signal?.aborted) throw new Error('Request cancelled')
  const controller = new AbortController()
  const abort = () => controller.abort()
  const timeout = setTimeout(abort, 9000)
  signal?.addEventListener('abort', abort)
  try {
    const response = await fetch(url, { signal: controller.signal })
    if (!response.ok) throw new Error(`Conditions service returned ${response.status}`)
    return await response.json()
  } finally {
    clearTimeout(timeout)
    signal?.removeEventListener('abort', abort)
  }
}

async function current(point: Point, endpoint: string, fields: string, signal?: AbortSignal) {
  const [lat, lon] = coordinates(point)
  const url = `${endpoint}?latitude=${lat}&longitude=${lon}&timeformat=unixtime&current=${fields}`
  const { current } = await request<{ current: Record<string, number | null> }>(url, signal)
  const seconds = nonnegative(current?.time)
  if (seconds == null || Math.abs(Date.now() - seconds * 1000) > 2 * HOUR) {
    throw new Error('Current conditions unavailable')
  }
  return { values: current, time: new Date(seconds * 1000).toISOString() }
}

export async function fetchAirQuality(point: Point, signal?: AbortSignal): Promise<AirQuality> {
  const { values, time } = await current(
    point,
    'https://air-quality-api.open-meteo.com/v1/air-quality',
    'us_aqi,pm2_5',
    signal,
  )
  const aqi = nonnegative(values.us_aqi)
  const pm25 = nonnegative(values.pm2_5)
  if (aqi == null && pm25 == null) throw new Error('Air quality unavailable')
  return { aqi, pm25, time }
}

export async function fetchWind(point: Point, signal?: AbortSignal): Promise<Wind> {
  const { values, time } = await current(
    point,
    'https://api.open-meteo.com/v1/forecast',
    'wind_speed_10m,wind_direction_10m&models=gfs_global&wind_speed_unit=mph',
    signal,
  )
  const speed = nonnegative(values.wind_speed_10m)
  const from = nonnegative(values.wind_direction_10m)
  if (speed == null) throw new Error('Wind unavailable')
  const direction = speed > 0 && from != null && from <= 360 ? from % 360 : null
  return { speed, direction, time }
}

export function pollenReportUrl(point: Point) {
  return 'https://weather.com/forecast/allergy/l/' + coordinates(point).join(',')
}

type Site = Point & { slug: string; name: string }
type Feature = { properties: { city: string }; geometry: { coordinates: [number, number] } }
type ForecastRow = {
  ts: string
  tree: number | null
  grass: number | null
  weed: number | null
  risk_tree?: string
  risk_grass?: string
  risk_weed?: string
}
type Forecast = { city: string; stale?: boolean; rows: ForecastRow[] }

let sites: { expires: number; list: Site[] } | undefined

// Only use the map to locate supported cities. Its values are daily maxima.
async function pollenSites(signal?: AbortSignal) {
  if (sites && sites.expires > Date.now()) return sites.list
  const [{ features }, { cities }] = await Promise.all([
    request<{ features: Feature[] }>(POLLEN + 'map-data?date=latest', signal),
    request<{ cities: { slug: string; name: string }[] }>(POLLEN + 'cities', signal),
  ])
  const names = new Map(cities.map(({ slug, name }) => [slug, name]))
  const list = features.flatMap(({ geometry, properties }) => {
    const [lon, lat] = geometry?.coordinates ?? []
    const slug = properties?.city
    const name = names.get(slug)
    return name && valid({ lat, lon }) ? [{ lat, lon, slug, name }] : []
  })
  if (list.length) sites = { expires: Date.now() + HOUR, list }
  return list
}

function milesBetween(a: Point, b: Point) {
  const rad = Math.PI / 180
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2
  return 3958.8 * 2 * Math.asin(Math.sqrt(Math.min(1, h)))
}

export async function fetchPollen(point: Point, signal?: AbortSignal): Promise<Pollen | null> {
  if (!valid(point)) throw new Error('Invalid map point')
  let nearest: Site | undefined
  let miles = MAX_POLLEN_MILES
  for (const site of await pollenSites(signal)) {
    const distance = milesBetween(point, site)
    if (distance <= miles) {
      nearest = site
      miles = distance
    }
  }
  if (!nearest) return null
  const forecast = await request<Forecast>(
    POLLEN + 'forecast?city=' + encodeURIComponent(nearest.slug),
    signal,
  )
  if (forecast.stale || forecast.city !== nearest.slug) return null
  const now = Date.now()
  const row = forecast.rows.find(({ ts }) => {
    const ahead = Date.parse(ts) - now
    return ahead >= 0 && ahead <= HOUR
  })
  if (!row) return null
  const tree = nonnegative(row.tree)
  const grass = nonnegative(row.grass)
  const weed = nonnegative(row.weed)
  if (tree == null && grass == null && weed == null) return null
  // Provider risks account for individual allergens, not just category sums.
  return {
    city: nearest.name,
    miles,
    time: new Date(row.ts).toISOString(),
    tree,
    grass,
    weed,
    treeRisk: tree != null && typeof row.risk_tree === 'string' ? row.risk_tree : null,
    grassRisk: grass != null && typeof row.risk_grass === 'string' ? row.risk_grass : null,
    weedRisk: weed != null && typeof row.risk_weed === 'string' ? row.risk_weed : null,
  }
}
