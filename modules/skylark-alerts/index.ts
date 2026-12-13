import { requireOptionalNativeModule } from 'expo'
import { Platform } from 'react-native'

type AlertPlace = { id: string; name: string; lat: number; lon: number }
type Alerts = {
  configure(json: string): Promise<void>
  notificationsAllowed(): Promise<boolean>
  testNotification(): Promise<void>
}

const native = Platform.OS === 'android' ? requireOptionalNativeModule<Alerts>('SkylarkAlerts') : null
export const alertsSupported = !!native

export async function testNotification() {
  if (native) await native.testNotification()
}

export async function notificationsAllowed(): Promise<boolean> {
  return native ? native.notificationsAllowed() : false
}

/** An empty list revokes opt-in and removes all background coordinates. */
export async function configureAlerts(places: readonly AlertPlace[]): Promise<void> {
  if (!native) return
  const targets = places.map(({ id, name, lat, lon }) => ({ id, name, lat, lon }))
  await native.configure(JSON.stringify(targets))
}
