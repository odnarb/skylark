import type { Comparison } from '../types.ts'
import { dayKey, fahrenheit, type Observation } from './forecast.ts'

export type PreviousRun = {
  hourly: { time: number[]; temperature_2m_previous_day1: (number | null)[] }
}

type Sample = { time: number; temp: number | null }

// NWS retains a rolling seven days of observations. Only the six intervening
// local calendar days are guaranteed to be covered by the retention window.
export function compareDays(
  observations: Observation[],
  run: PreviousRun,
  timezone: string,
  now: number,
): Comparison[] {
  const localDay = dayKey(timezone)
  const today = localDay(now)
  const start = new Date(Date.parse(today) - 6 * 86400000).toISOString().slice(0, 10)
  function extrema(samples: Sample[]) {
    const days = new Map<string, { high: number; low: number; hours: Set<number> }>()
    for (const { temp, time } of samples) {
      if (temp === null || !Number.isFinite(temp) || !Number.isFinite(time)) continue
      const date = localDay(time)
      if (date < start || date >= today) continue
      const day = days.get(date) ?? { high: -Infinity, low: Infinity, hours: new Set<number>() }
      day.high = Math.max(day.high, temp)
      day.low = Math.min(day.low, temp)
      // Count distinct elapsed hours. Special reports or DST must not cause
      // a burst of observations to masquerade as a full day.
      day.hours.add(Math.floor(time / 3600000))
      days.set(date, day)
    }
    for (const [date, { hours }] of days) {
      if (hours.size < 18 || Math.max(...hours) - Math.min(...hours) < 20) days.delete(date)
    }
    return days
  }
  const observed = extrema(
    observations.map((o) => ({
      time: Date.parse(o.timestamp),
      temp: fahrenheit(o.temperature),
    })),
  )
  const predicted = extrema(
    run.hourly.time.map((t, i) => ({
      time: t * 1000,
      temp: run.hourly.temperature_2m_previous_day1[i],
    })),
  )
  return [...observed.keys()]
    .sort()
    .reverse()
    .flatMap((date) => {
      const obs = observed.get(date)!
      const pred = predicted.get(date)
      if (!pred) return []
      return [
        {
          date,
          observedHigh: Math.round(obs.high),
          observedLow: Math.round(obs.low),
          predictedHigh: Math.round(pred.high),
          predictedLow: Math.round(pred.low),
        },
      ]
    })
}
