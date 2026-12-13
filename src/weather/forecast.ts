import type { Condition, Day, Hour, Weather } from '../types.ts'

export type Quantity = { value?: number | null; unitCode?: string; qualityControl?: string }
export type Observation = {
  timestamp: string
  temperature?: Quantity
  windChill?: Quantity
  heatIndex?: Quantity
  relativeHumidity?: Quantity
  windSpeed?: Quantity
  windDirection?: Quantity
  dewpoint?: Quantity
  visibility?: Quantity
  barometricPressure?: Quantity
  textDescription?: string
  stationId?: string
}

export type Period = {
  startTime: string
  temperature: number
  temperatureUnit: string
  isDaytime: boolean
  shortForecast: string
  probabilityOfPrecipitation?: Quantity
  relativeHumidity?: Quantity
  windSpeed?: string
}

type Series = Record<string, (number | null)[]>
export type Model = {
  timezone: string
  utc_offset_seconds: number
  current: Record<string, number | null>
  daily: Series
  hourly: Series
}

const HOUR = 3600000
const descriptions: Record<Condition, string> = {
  clear: 'Clear',
  partly: 'Partly cloudy',
  cloudy: 'Cloudy',
  fog: 'Fog',
  rain: 'Rain',
  sleet: 'Wintry mix',
  snow: 'Snow',
  storm: 'Thunderstorms',
}

function fromWmo(code: number): Condition {
  if (code >= 95) return 'storm'
  if (code === 85 || code === 86 || (code >= 71 && code <= 77)) return 'snow'
  if ([56, 57, 66, 67].includes(code)) return 'sleet'
  if (code >= 51) return 'rain'
  if (code >= 45) return 'fog'
  if (code === 3) return 'cloudy'
  if (code === 2) return 'partly'
  return 'clear'
}

function fromText(text: string, fallback: Condition): Condition {
  if (/thunder/i.test(text)) return 'storm'
  if (/sleet|freezing (rain|drizzle)|wintry|ice pellets|rain.*snow|snow.*rain/i.test(text))
    return 'sleet'
  if (/snow|flurr|blizzard/i.test(text)) return 'snow'
  if (/rain|drizzle|shower/i.test(text)) return 'rain'
  if (/fog|haze|smoke|mist/i.test(text)) return 'fog'
  if (/partly|few clouds|scattered clouds/i.test(text)) return 'partly'
  if (/cloud|overcast/i.test(text)) return 'cloudy'
  if (/clear|fair|sunny/i.test(text)) return 'clear'
  return fallback
}

const valid = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n)
const round = (n: unknown) => (valid(n) ? Math.round(n) : null)
const iso = (seconds: number) => new Date(seconds * 1000).toISOString()

function usable(q?: Quantity): q is Quantity & { value: number } {
  return valid(q?.value) && !['X', 'Z'].includes(q.qualityControl ?? '')
}

function read(q: Quantity | undefined, unit: string) {
  return usable(q) && q.unitCode?.endsWith(':' + unit) ? q.value : null
}

export function fahrenheit(q?: Quantity): number | null {
  if (!usable(q)) return null
  if (q.unitCode?.endsWith('degC')) return q.value * 1.8 + 32
  return q.unitCode?.endsWith('degF') ? q.value : null
}

function mph(q?: Quantity) {
  if (!usable(q)) return null
  if (q.unitCode?.endsWith('km_h-1')) return round(q.value / 1.609344)
  if (q.unitCode?.endsWith('m_s-1')) return round(q.value * 2.23694)
  return null
}

// Device time zone may differ from that of the selected location.
export function dayKey(timeZone: string) {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
  return (ms: number) => {
    const [month, day, year] = formatter.format(ms).split('/')
    return `${year}-${month}-${day}`
  }
}

function modelDays({ daily, utc_offset_seconds }: Model): Day[] {
  return daily.time.flatMap((time, i) => {
    const high = round(daily.temperature_2m_max?.[i])
    const low = round(daily.temperature_2m_min?.[i])
    const code = daily.weather_code?.[i]
    if (!valid(time) || high === null || low === null || !valid(code)) return []
    const condition = fromWmo(code)
    return [
      {
        // Open-Meteo's daily timestamps use a single offset throughout the result.
        date: iso(time + utc_offset_seconds).slice(0, 10),
        high,
        low,
        precip: round(daily.precipitation_probability_max?.[i]),
        condition,
        summary: condition === 'clear' ? 'Sunny' : descriptions[condition],
        source: 'NOAA GFS',
      },
    ]
  })
}

function mergeHours(model: Model | null, periods: Period[], now: number): Hour[] {
  const hours = new Map<number, Hour>()
  const h = model?.hourly
  h?.time?.forEach((time, i) => {
    const temp = round(h.temperature_2m?.[i])
    const code = h.weather_code?.[i]
    if (!valid(time) || temp === null || !valid(code)) return
    hours.set(time * 1000, {
      time: iso(time),
      temp,
      condition: fromWmo(code),
      isDay: !!h.is_day?.[i],
      precip: round(h.precipitation_probability?.[i]),
      wind: round(h.wind_speed_10m?.[i]),
    })
  })
  // NWS periods take precedence over model guidance for the same instant.
  for (const p of periods) {
    const time = Date.parse(p.startTime)
    if (!valid(time) || !valid(p.temperature)) continue
    const backup = hours.get(time)
    const speed = p.windSpeed?.match(/^(\d+) mph$/i)
    hours.set(time, {
      time: p.startTime,
      isDay: p.isDaytime,
      temp: Math.round(p.temperatureUnit === 'C' ? p.temperature * 1.8 + 32 : p.temperature),
      condition: fromText(p.shortForecast, backup?.condition ?? 'cloudy'),
      precip: round(p.probabilityOfPrecipitation?.value) ?? backup?.precip ?? null,
      wind: speed ? Number(speed[1]) : (backup?.wind ?? null),
    })
  }
  return [...hours.keys()]
    .filter((t) => t + HOUR > now)
    .sort((a, b) => a - b)
    .map((t) => hours.get(t)!)
}

// Only used if the daily service is unavailable. Label today's remaining
// forecast explicitly and exclude an incomplete final forecast day.
function deriveDays(hours: Hour[], today: string, dateOf: (ms: number) => string): Day[] {
  const grouped = new Map<string, Hour[]>()
  for (const hour of hours) {
    const key = dateOf(Date.parse(hour.time))
    if (!grouped.has(key)) grouped.set(key, [])
    grouped.get(key)!.push(hour)
  }
  return [...grouped.entries()].flatMap(([date, values]) => {
    if (date !== today && values.length < 23) return []
    const temps = values.map((v) => v.temp)
    const chances = values.map((v) => v.precip).filter(valid)
    const { condition } = values.find((v) => v.isDay) ?? values[0]
    return [
      {
        date,
        high: Math.max(...temps),
        low: Math.min(...temps),
        condition,
        precip: chances.length ? Math.max(...chances) : null,
        source: date === today ? 'NWS remaining hours' : 'NWS hourly',
        summary: descriptions[condition],
      },
    ]
  })
}

export function buildWeather(
  model: Model | null,
  periods: Period[],
  obs: Observation | null,
  timezone: string,
  now: number,
): Weather {
  const dateOf = dayKey(timezone)
  const today = dateOf(now)
  const all = mergeHours(model, periods, now)
  const first = all[0]
  if (!first || Date.parse(first.time) > now + HOUR) throw new Error('No recent hourly forecast')
  const days = model?.daily?.time ? modelDays(model).filter((d) => d.date >= today) : []
  const m = model?.current
  const observed = round(fahrenheit(obs?.temperature))
  const useStation = obs && observed !== null && now - Date.parse(obs.timestamp) < 2 * HOUR
  const useModel = m && valid(m.temperature_2m) && valid(m.time) && now - m.time * 1000 < 2 * HOUR
  const backup = valid(m?.weather_code) ? fromWmo(m.weather_code) : first.condition
  const condition = useStation ? fromText(obs.textDescription ?? '', backup) : backup
  const isDay = useModel ? !!m.is_day : first.isDay
  // Keep these measurements tied to the displayed station or model timestamp.
  const pressurePa = useStation ? read(obs.barometricPressure, 'Pa') : null
  const modelNow = !useStation && useModel ? m : undefined
  const current: Weather['current'] = {
    time: useStation ? obs.timestamp : useModel ? iso(m.time!) : first.time,
    source: useStation ? `NWS · ${obs.stationId}` : useModel ? 'NOAA GFS' : 'NWS hourly',
    temp: useStation ? observed : useModel ? Math.round(m.temperature_2m!) : first.temp,
    feelsLike: useStation
      ? round(fahrenheit(obs.windChill) ?? fahrenheit(obs.heatIndex))
      : round(modelNow?.apparent_temperature),
    humidity: useStation
      ? round(usable(obs.relativeHumidity) ? obs.relativeHumidity.value : null)
      : round(modelNow?.relative_humidity_2m),
    wind: useStation ? mph(obs.windSpeed) : (round(modelNow?.wind_speed_10m) ?? first.wind ?? null),
    windDegrees: useStation
      ? read(obs.windDirection, 'degree_(angle)')
      : (modelNow?.wind_direction_10m ?? null),
    dewPoint: round(useStation ? fahrenheit(obs.dewpoint) : modelNow?.dew_point_2m),
    visibilityMeters: useStation ? read(obs.visibility, 'm') : (modelNow?.visibility ?? null),
    pressureHpa: pressurePa != null ? pressurePa / 100 : (modelNow?.pressure_msl ?? null),
    precip: first.precip,
    condition,
    isDay,
    label: condition === 'clear' && isDay ? 'Sunny' : descriptions[condition],
  }
  return {
    timezone,
    current,
    updatedAt: new Date(now).toISOString(),
    hours: all.slice(0, 48),
    days: days[0]?.date === today ? days.slice(0, 10) : deriveDays(all, today, dateOf).slice(0, 10),
  }
}
