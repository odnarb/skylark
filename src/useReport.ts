import { useCallback, useEffect, useRef, useState } from 'react'
import { AppState } from 'react-native'
import { getCache, putCache } from './storage'
import type { Place, Weather, History } from './types'
import { fetchHistory, fetchWeather } from './weather'
import { dayKey } from './weather/forecast'

type Data = { weather: Weather; history: History }
type Snapshot<T> = { data: T; savedAt: number }
type State<T> = Partial<Snapshot<T>> & { loading: boolean; error: boolean }
const providers = { weather: fetchWeather, history: fetchHistory }
const minute = 60_000

// One keyed screen tree per location. Slow requests cannot update the next place.
export function useReport<K extends keyof Data>(place: Place, kind: K, active: boolean) {
  type Record = Data[K]
  const [state, setState] = useState<State<Record>>({ loading: true, error: false })
  const generation = useRef(0)
  const running = useRef(false)
  const load = useCallback(
    async (force: boolean) => {
      if (running.current && !force) return
      const token = ++generation.current
      running.current = true
      const cache = await getCache<Snapshot<Record>>(place, kind).catch(() => null)
      if (token !== generation.current) return
      if (cache?.data) {
        const now = Date.now()
        const zone = place.timezone || (cache.data as Weather).timezone || 'UTC'
        const age = now - cache.savedAt
        const dayOf = dayKey(zone)
        const ttl =
          kind === 'weather'
            ? 15 * minute
            : (cache.data as History).rows.length
              ? 6 * 60 * minute
              : 15 * minute
        const fresh =
          age >= 0 &&
          age < ttl &&
          dayOf(cache.savedAt) === dayOf(now) &&
          (kind === 'history' || Math.floor(cache.savedAt / 3600000) === Math.floor(now / 3600000))
        if (fresh && !force) {
          running.current = false
          setState({ ...cache, loading: false, error: false })
          return
        }
      }
      setState((prev) => ({ ...prev, ...(cache || {}), loading: true, error: false }))
      try {
        const data = (await providers[kind](place)) as Record
        if (token !== generation.current) return
        const next = { data, savedAt: Date.now() }
        setState({ ...next, loading: false, error: false })
        void putCache(place, kind, next).catch(() => {})
      } catch {
        if (token === generation.current) setState((prev) => ({ ...prev, loading: false, error: true }))
      } finally {
        if (token === generation.current) running.current = false
      }
    },
    [place, kind],
  )
  useEffect(
    () => () => {
      generation.current++
      running.current = false
    },
    [load],
  )
  useEffect(() => {
    if (!active) return
    const check = () => void load(false)
    check()
    const listener = AppState.addEventListener('change', (s) => {
      if (s === 'active') check()
    })
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') check()
    }, 5 * minute)
    return () => {
      listener.remove()
      clearInterval(timer)
    }
  }, [active, load])
  return { ...state, refresh: () => void load(true) }
}
