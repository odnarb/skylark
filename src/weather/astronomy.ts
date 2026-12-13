import { getMoonIllumination, getMoonTimes, getTimes } from 'suncalc'
import type { Place } from '../types.ts'
import { dayKey } from './forecast.ts'

const MINUTE = 60_000
const DAY = 1440 * MINUTE

// Find the first UTC minute of a civil date, including midnight clock changes.
// Intl supplies the selected place's time zone rules, independent of the phone.
function midnight(utc: number, dateOf: (ms: number) => string) {
  const key = new Date(utc).toISOString().slice(0, 10)
  let lo = utc / MINUTE - 15 * 60
  let hi = utc / MINUTE + 15 * 60
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2)
    if (dateOf(mid * MINUTE) < key) lo = mid + 1
    else hi = mid
  }
  return lo * MINUTE
}

export function lunarPhase(at: number) {
  const { fraction, phase, waxing } = getMoonIllumination(new Date(at))
  // Use the four principal names within roughly half a day of the event.
  const quarter = Math.round(phase * 4)
  const name =
    Math.abs(phase - quarter / 4) <= 1 / 60
      ? ['New moon', 'First quarter', 'Full moon', 'Last quarter'][quarter % 4]
      : (waxing ? 'Waxing ' : 'Waning ') + (fraction < 0.5 ? 'crescent' : 'gibbous')
  return { fraction, name, waxing }
}

export function skyEvents({ lat, lon }: Pick<Place, 'lat' | 'lon'>, zone: string, date: string) {
  const dateOf = dayKey(zone)
  const utc = Date.parse(date + 'T00:00:00Z')
  const start = midnight(utc, dateOf)
  const end = midnight(utc + DAY, dateOf)
  const offset = (utc - start) / MINUTE
  // SunCalc returns exactly 24 hours for a fixed offset. Trim the last hour
  // in spring and include a second window for the extra hour in autumn.
  const windows = [start]
  if (end - start > DAY) windows.push(start + DAY)
  const events = windows.map((ms) => {
    const anchor = new Date(ms)
    const sun = getTimes(anchor, lat, lon, 0, offset)
    const moon = getMoonTimes(anchor, lat, lon, offset)
    return { sun, moon }
  })
  function select(event: (pair: (typeof events)[number]) => Date | null | undefined) {
    for (const pair of events) {
      const ms = event(pair)?.getTime()
      if (ms !== undefined && ms >= start && ms < end) return ms
    }
    return null
  }
  const sunrise = select((e) => e.sun.sunrise)
  const sunset = select((e) => e.sun.sunset)
  const moonrise = select((e) => e.moon.rise)
  const moonset = select((e) => e.moon.set)
  // Near the poles, daylight can wrap around midnight, last all day or
  // include only one crossing. Count just the portion inside this local date.
  let daylight = (sunset ?? end) - (sunrise ?? start)
  if (daylight < 0) daylight += end - start
  if (sunrise == null && sunset == null && events[0].sun.alwaysDown) daylight = 0
  // Match almanac minute precision without rounding 23:59 into tomorrow.
  const nearestMinute = (time: number | null) =>
    time == null ? null : Math.min(end - MINUTE, Math.round(time / MINUTE) * MINUTE)
  return {
    sunrise: nearestMinute(sunrise),
    sunset: nearestMinute(sunset),
    moonrise: nearestMinute(moonrise),
    moonset: nearestMinute(moonset),
    daylightMinutes: Math.round(daylight / MINUTE),
    midpoint: (start + end) / 2,
  }
}
