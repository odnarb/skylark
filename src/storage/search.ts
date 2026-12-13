import type { Place } from '../types.ts'
import { validCoordinates } from './settings.ts'

type Match = {
  id: number
  name: string
  admin1?: string
  country_code: string
  latitude: number
  longitude: number
  timezone?: string
}

export function coordinatePlace(latitude: number, longitude: number): Place {
  if (!validCoordinates(latitude, longitude)) {
    throw new Error('Use a latitude from −90 to 90 and a longitude from −180 to 180.')
  }
  const lat = Number(latitude.toFixed(5))
  const lon = Number(longitude.toFixed(5))
  return {
    id: 'pin:' + lat + ',' + lon,
    name: lat + ', ' + lon,
    region: 'Coordinates',
    country: 'ZZ',
    lat,
    lon,
  }
}

// Treat typed coordinates as a local pin, including when the device is offline.
const pair = /^([+-]?(?:\d+(?:\.\d*)?|\.\d+))(?:\s*,\s*|\s+)([+-]?(?:\d+(?:\.\d*)?|\.\d+))$/

export async function searchPlaces(query: string, signal?: AbortSignal): Promise<Place[]> {
  const name = query.trim().replace(/−/g, '-')
  if (name.length < 2 || signal?.aborted) return []
  const match = name.match(pair)
  if (match) return [coordinatePlace(Number(match[1]), Number(match[2]))]
  // Keep partially entered coordinates off the network. Five-digit US ZIPs are searchable.
  if (/^[+.,\d\s-]+$/.test(name) && !/^\d{5}$/.test(name)) return []

  const url =
    'https://geocoding-api.open-meteo.com/v1/search?name=' +
    encodeURIComponent(name) +
    '&countryCode=US&language=en&count=10'
  const controller = new AbortController()
  const abort = () => controller.abort()
  signal?.addEventListener('abort', abort)
  const timer = setTimeout(abort, 10_000)
  try {
    const response = await fetch(url, { signal: controller.signal })
    if (!response.ok) throw new Error('Search failed')
    const { results = [] } = (await response.json()) as { results?: Match[] }
    return results
      .filter(
        (r) =>
          r?.country_code === 'US' &&
          Number.isInteger(r.id) &&
          typeof r.name === 'string' &&
          r.name.trim() &&
          validCoordinates(r.latitude, r.longitude),
      )
      .map((r) => ({
        id: 'geo:' + r.id,
        name: r.name,
        region: typeof r.admin1 === 'string' ? r.admin1 : '',
        country: r.country_code,
        lat: r.latitude,
        lon: r.longitude,
        timezone: typeof r.timezone === 'string' && r.timezone.trim() ? r.timezone : undefined,
      }))
  } catch {
    if (signal?.aborted) return []
    throw new Error('Place search is unavailable. Try again or enter latitude, longitude.')
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', abort)
  }
}
