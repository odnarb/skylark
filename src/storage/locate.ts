import * as Location from 'expo-location'
import { Platform } from 'react-native'
import type { Place } from '../types.ts'
import { coordinatePlace } from './search.ts'

async function deadline<T>(request: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      request,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Location timed out')), ms)
      }),
    ])
  } finally {
    if (timer !== undefined) clearTimeout(timer)
  }
}

/** Read a single approximate location. No background tracking. */
export async function locate(): Promise<Place> {
  const permission = await Location.requestForegroundPermissionsAsync().catch(() => null)
  if (!permission?.granted) {
    throw new Error('Allow location access while using the app, or search for a place instead.')
  }

  // A GPS-only phone should not need to enable network-based Location Accuracy.
  const android = Platform.OS === 'android'
  const providers = android ? await Location.getProviderStatusAsync().catch(() => null) : null
  const fix = await deadline(
    Location.getCurrentPositionAsync({
      accuracy: android && !providers?.networkAvailable ? Location.Accuracy.High : Location.Accuracy.Balanced,
      mayShowUserSettingsDialog: false,
    }),
    20_000,
  ).catch(() => null)
  if (!fix) throw new Error('Couldn’t get your location. Check location services or enter a city.')

  // About a city block is sufficient. Never persist an address or a precise GPS fix.
  const latitude = Number(fix.coords.latitude.toFixed(3))
  const longitude = Number(fix.coords.longitude.toFixed(3))
  const point = coordinatePlace(latitude, longitude)
  const label =
    Platform.OS === 'web'
      ? undefined
      : (await deadline(Location.reverseGeocodeAsync({ latitude, longitude }), 4_000).catch(() => []))[0]
  const code = label?.isoCountryCode?.toUpperCase()
  return {
    ...point,
    name: label?.city || label?.district || point.name,
    region: label?.region || 'GPS location',
    country: code && /^[A-Z]{2}$/.test(code) ? code : point.country,
  }
}
