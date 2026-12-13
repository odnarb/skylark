import type { Place, Settings } from '../types.ts'

const chicago: Place = {
  id: 'geo:4887398',
  name: 'Chicago',
  region: 'Illinois',
  country: 'US',
  lat: 41.8781,
  lon: -87.6298,
  timezone: 'America/Chicago',
}

export function initialSettings(): Settings {
  return {
    places: [{ ...chicago }],
    alerts: false,
    currentId: chicago.id,
    defaultId: chicago.id,
    unit: 'F',
    theme: 'system',
  }
}

export function validCoordinates(lat: number, lon: number) {
  return Number.isFinite(lat) && Math.abs(lat) <= 90 && Number.isFinite(lon) && Math.abs(lon) <= 180
}

function nonempty(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0
}

function validPlace(place: Partial<Place> | null): place is Place {
  return (
    !!place &&
    nonempty(place.id) &&
    nonempty(place.name) &&
    typeof place.region === 'string' &&
    nonempty(place.country) &&
    /^[A-Z]{2}$/.test(place.country) &&
    (place.timezone === undefined || nonempty(place.timezone)) &&
    typeof place.lat === 'number' &&
    typeof place.lon === 'number' &&
    validCoordinates(place.lat, place.lon)
  )
}

/** Empty places is an intentional preference, preserved even after a restart. */
export function readSettings(input: unknown): Settings {
  const saved = input as Partial<Settings> | null
  if (!Array.isArray(saved?.places)) return initialSettings()
  const seen = new Set<string>()
  const places = saved.places.filter((place) => {
    if (!validPlace(place) || seen.has(place.id)) return false
    seen.add(place.id)
    return true
  })
  const defaultId =
    saved.defaultId && seen.has(saved.defaultId) ? saved.defaultId : (places[0]?.id ?? '')
  return {
    places,
    defaultId,
    alerts: saved.alerts === true,
    currentId: saved.currentId && seen.has(saved.currentId) ? saved.currentId : defaultId,
    unit: saved.unit === 'C' ? 'C' : 'F',
    theme: saved.theme === 'light' || saved.theme === 'dark' ? saved.theme : 'system',
  }
}

export function addPlace(settings: Settings, place: Place): Settings {
  if (!validPlace(place)) throw new Error('Choose a location with valid coordinates.')
  const places = settings.places.some((p) => p.id === place.id)
    ? settings.places.map((p) => (p.id === place.id ? place : p))
    : [...settings.places, place]
  return { ...settings, places, currentId: place.id, defaultId: settings.defaultId || place.id }
}

export function removePlace(settings: Settings, id: string): Settings {
  return readSettings({ ...settings, places: settings.places.filter((place) => place.id !== id) })
}

export function defaultPlace(settings: Settings, id: string): Settings {
  return settings.places.some((place) => place.id === id) ? { ...settings, defaultId: id } : settings
}
