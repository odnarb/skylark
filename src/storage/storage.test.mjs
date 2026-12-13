import assert from 'node:assert/strict'
import test from 'node:test'
import { addPlace, defaultPlace, initialSettings, readSettings, removePlace } from './settings.ts'
import { searchPlaces, coordinatePlace } from './search.ts'
import { createStorage } from './store.ts'

const start = initialSettings()
const chicago = start.places[0]
const pin = coordinatePlace(40, -100)
const coast = coordinatePlace(45, -124)

test('alerts are opt-in, persist across restarts and follow saved locations', async () => {
  assert.equal(readSettings({ places: [chicago] }).alerts, false)
  assert.equal(readSettings({ ...start, alerts: 'true' }).alerts, false)
  const db = memoryBackend()
  await createStorage(db).saveSettings({ ...start, alerts: true })
  const saved = await createStorage(db).loadSettings()
  assert.equal(saved.alerts, true)
  const withPin = addPlace(saved, pin)
  assert.equal(removePlace(withPin, chicago.id).alerts, true)
})

function memoryBackend() {
  const data = new Map()
  return {
    async getItem(key) {
      return data.get(key) ?? null
    },
    async setItem(key, value) {
      data.set(key, value)
    },
    async removeItem(key) {
      data.delete(key)
    },
  }
}

test('Chicago starts as home. Adding a place switches to it without changing home or duplicating pins', () => {
  assert.equal(chicago.name, 'Chicago')
  assert.equal(chicago.region, 'Illinois')
  assert.equal(chicago.timezone, 'America/Chicago')
  const places = addPlace(addPlace(addPlace(start, pin), coast), pin)
  assert.deepEqual(places.places, [chicago, pin, coast])
  assert.equal(places.currentId, pin.id)
  assert.equal(places.defaultId, chicago.id)
  assert.deepEqual(start.places, [chicago])
  assert.deepEqual(defaultPlace(places, 'missing'), places)
})

test('removing the selected location goes home, removing home chooses the first remaining place', () => {
  const many = defaultPlace(addPlace(addPlace(start, pin), coast), pin.id)
  assert.equal(removePlace(many, coast.id).currentId, pin.id)
  assert.equal(removePlace(many, pin.id).currentId, coast.id)
  assert.equal(removePlace(many, pin.id).defaultId, chicago.id)
})

test('empty lists stay empty through a restart. Adding again sets a new home', async () => {
  const backend = memoryBackend()
  const store = createStorage(backend)
  const empty = removePlace(await store.loadSettings(), chicago.id)
  await store.saveSettings(empty)
  const restored = await createStorage(backend).loadSettings()
  assert.deepEqual(restored.places, [])
  assert.equal(restored.currentId, '')
  assert.equal(restored.defaultId, '')
  assert.equal(addPlace(restored, pin).defaultId, pin.id)
})

test('rapid writes persist the latest settings and start on home', async () => {
  const backend = memoryBackend()
  const store = createStorage(backend)
  const settings = { ...addPlace(start, pin), unit: 'C', theme: 'dark' }
  await Promise.all([store.saveSettings(start), store.saveSettings(settings)])
  const restored = await createStorage(backend).loadSettings()
  assert.deepEqual(restored, { ...settings, currentId: chicago.id })
})

test('weather and history are isolated by location, purged on removal, and protected from late responses', async () => {
  const backend = memoryBackend()
  const store = createStorage(backend)
  await store.saveSettings(addPlace(start, pin))
  await store.putCache(chicago, 'weather', { current: 54 })
  await store.putCache(pin, 'weather', { current: 46 })
  await store.putCache(pin, 'history', { rows: [] })
  assert.deepEqual(await store.getCache(pin, 'weather'), { current: 46 })
  assert.deepEqual(await store.getCache(pin, 'history'), { rows: [] })
  assert.equal(await store.getCache({ ...pin, lat: 43 }, 'weather'), null)
  await store.saveSettings(start)
  await store.putCache(pin, 'weather', { current: 47 })
  const restored = createStorage(backend)
  assert.equal(await restored.getCache(pin, 'weather'), null)
  assert.equal(await restored.getCache(pin, 'history'), null)
  assert.deepEqual(await restored.getCache(chicago, 'weather'), { current: 54 })
})

test('invalid saved entries, duplicate entries and dangling IDs are repaired', () => {
  const places = [null, pin, pin, { ...coast, lat: 95 }, chicago]
  const restored = readSettings({ places, currentId: 'unknown', defaultId: 'unknown' })
  assert.deepEqual(restored.places, [pin, chicago])
  assert.equal(restored.defaultId, pin.id)
  assert.equal(restored.currentId, pin.id)
  assert.deepEqual(readSettings(null), start)
})

test('coordinates stay local, accept a copied minus sign and reject out-of-range values', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch')
  assert.deepEqual(await searchPlaces('40.00, −100'), [pin])
  assert.deepEqual(await searchPlaces('40 -100'), [pin])
  assert.deepEqual(await searchPlaces('40.123, -'), [])
  await assert.rejects(searchPlaces('91, 130'), /latitude/)
  await assert.rejects(searchPlaces('0, 181'), /longitude/)
  assert.equal(fetch.mock.callCount(), 0)
})

test('city and ZIP searches handle state qualifiers and match existing saved IDs', async (t) => {
  const fetch = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({
      results: [
        {
          id: 4887398,
          name: 'Chicago',
          admin1: 'Illinois',
          country_code: 'US',
          latitude: 41.8781,
          longitude: -87.6298,
          timezone: 'America/Chicago',
        },
        { id: 1, name: 'Missing coordinates', country_code: 'US' },
      ],
    }),
  )
  assert.deepEqual(await searchPlaces('Chicago, IL'), [chicago])
  assert.deepEqual(await searchPlaces('60601'), [chicago])
  assert.match(fetch.mock.calls[0].arguments[0], /name=Chicago%2C%20IL&countryCode=US/)
  assert.match(fetch.mock.calls[1].arguments[0], /name=60601/)
})

test('cancelling a search is silent while a service failure explains the fallback', async (t) => {
  const cancelled = new AbortController()
  cancelled.abort()
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 503 }))
  assert.deepEqual(await searchPlaces('Evanston', cancelled.signal), [])
  assert.equal(fetch.mock.callCount(), 0)
  await assert.rejects(searchPlaces('Evanston'), /latitude, longitude/)
})

test('a failed write does not block later saves', async (t) => {
  const backend = memoryBackend()
  const failing = t.mock.method(backend, 'setItem', async () => {
    throw new Error('Disk full')
  })
  const store = createStorage(backend)
  await assert.rejects(store.saveSettings(start), /Disk full/)
  failing.mock.restore()
  await store.saveSettings({ ...start, unit: 'C' })
  assert.equal((await store.loadSettings()).unit, 'C')
})
