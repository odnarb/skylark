import type { Place, Settings } from '../types.ts'
import { readSettings } from './settings.ts'

type Backend = {
  getItem(key: string): Promise<string | null>
  setItem(key: string, value: string): Promise<unknown>
  removeItem(key: string): Promise<unknown>
}

type Snapshot = 'weather' | 'history'
const settingsKey = 'weather:v1:settings'
const cacheKey = (id: string, key: Snapshot) => 'weather:v1:' + key + ':' + id

function decode(json: string | null) {
  if (json === null) return null
  try {
    return JSON.parse(json)
  } catch {
    return null
  }
}

export function createStorage(backend: Backend) {
  // A slower, older save must never replace a newer edit or resurrect a removed place's data.
  let pending = Promise.resolve()
  let savedIds: Set<string> | undefined
  async function readSaved() {
    const settings = readSettings(decode(await backend.getItem(settingsKey)))
    savedIds = new Set(settings.places.map((p) => p.id))
    return settings
  }

  function write(action: () => Promise<void>) {
    const result = pending.then(action)
    pending = result.catch(() => {})
    return result
  }

  return {
    async loadSettings(): Promise<Settings> {
      await pending
      const saved = await readSaved()
      return { ...saved, currentId: saved.defaultId }
    },

    saveSettings(settings: Settings): Promise<void> {
      return write(async () => {
        const data = readSettings(settings)
        const ids = new Set(data.places.map((p) => p.id))
        if (!savedIds) await readSaved()
        const previous = savedIds ?? []
        await backend.setItem(settingsKey, JSON.stringify(data))
        savedIds = ids
        for (const id of previous) {
          if (ids.has(id)) continue
          await backend.removeItem(cacheKey(id, 'weather'))
          await backend.removeItem(cacheKey(id, 'history'))
        }
      })
    },

    async getCache<T>(place: Place, key: Snapshot): Promise<T | null> {
      await pending
      const snapshot = decode(await backend.getItem(cacheKey(place.id, key)))
      return snapshot?.lat === place.lat && snapshot?.lon === place.lon ? (snapshot.data ?? null) : null
    },

    putCache<T>(place: Place, key: Snapshot, data: T): Promise<void> {
      return write(async () => {
        if (savedIds && !savedIds.has(place.id)) return
        await backend.setItem(
          cacheKey(place.id, key),
          JSON.stringify({ lat: place.lat, lon: place.lon, data }),
        )
      })
    },
  }
}
