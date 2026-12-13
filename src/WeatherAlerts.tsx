import { useEffect, useState } from 'react'
import { AppState, Linking, PermissionsAndroid, Platform, Switch, View } from 'react-native'
import { BellRing } from 'lucide-react-native'
import {
  alertsSupported,
  configureAlerts,
  notificationsAllowed,
  testNotification,
} from '../modules/skylark-alerts'
import type { Settings } from './types'
import { covered } from './weather'
import { row, spread, T, Tap, useTheme } from './ui'

export type AlertsStatus = 'off' | 'on' | 'blocked' | 'error' | 'empty'

export function useWeatherAlerts(settings?: Settings) {
  const [status, setStatus] = useState<AlertsStatus>('off')
  const places = settings?.places
  const enabled = settings?.alerts
  useEffect(() => {
    if (!alertsSupported || !places) return
    const targets = places.filter(covered)
    let live = true
    async function sync() {
      try {
        const blocked = enabled && !(await notificationsAllowed())
        if (!live) return
        await configureAlerts(enabled && !blocked ? targets : [])
        if (live) setStatus(!enabled ? 'off' : blocked ? 'blocked' : targets.length ? 'on' : 'empty')
      } catch {
        if (live) setStatus('error')
      }
    }
    void sync()
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void sync()
    })
    return () => {
      live = false
      subscription.remove()
    }
  }, [enabled, places])
  return status
}

export function AlertsSetting({
  status,
  settings,
  change,
}: {
  status: AlertsStatus
  settings: Settings
  change: (next: Settings) => void
}) {
  const c = useTheme()
  const [requesting, setRequesting] = useState(false)
  const [denied, setDenied] = useState(false)
  const [tested, setTested] = useState(false)
  useEffect(() => {
    if (!tested) return
    const id = setTimeout(() => setTested(false), 4500)
    return () => clearTimeout(id)
  }, [tested])
  useEffect(() => {
    if (!denied) return
    const observer = AppState.addEventListener('change', (state) => {
      if (state === 'active')
        void notificationsAllowed()
          .then((allowed) => {
            if (allowed) setDenied(false)
          })
          .catch(() => {})
    })
    return () => observer.remove()
  }, [denied])
  if (!alertsSupported) return null
  async function toggle(enabled: boolean) {
    setDenied(false)
    if (!enabled) {
      change({ ...settings, alerts: false })
      return
    }
    setRequesting(true)
    try {
      if (Platform.OS === 'android' && Platform.Version >= 33 && !(await notificationsAllowed())) {
        await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS)
      }
      if (await notificationsAllowed()) change({ ...settings, alerts: true })
      else setDenied(true)
    } catch {
      setDenied(true)
    } finally {
      setRequesting(false)
    }
  }
  const blocked = denied || status === 'blocked'
  return (
    <View style={{ marginTop: 20 }}>
      <View style={spread}>
        <View style={[row, { gap: 10, flex: 1 }]}>
          <BellRing color={c.accent} size={21} />
          <T kind="main" style={{ flexShrink: 1 }}>
            Significant weather alerts
          </T>
        </View>
        <Switch
          accessibilityLabel="Significant weather alerts"
          disabled={requesting}
          value={settings.alerts}
          onValueChange={toggle}
          trackColor={{ true: c.accent, false: c.line }}
          thumbColor={settings.alerts ? c.inverse : c.muted}
        />
      </View>
      <T kind="small" color={c.muted} style={{ lineHeight: 20, marginTop: 6 }}>
        Watches, warnings and severe NWS alerts for saved U.S. places. Checks about every 15 minutes.
        Android may delay them. Keep Wireless Emergency Alerts on.
      </T>
      {settings.alerts && status === 'on' && !blocked && (
        <Tap
          label="Send test notification"
          disabled={tested}
          onPress={() =>
            void testNotification()
              .then(() => setTested(true))
              .catch(() => setDenied(true))
          }
          style={{ justifyContent: 'center' }}
        >
          <T kind="label" color={c.accent}>
            {tested ? 'Test posted · Check your notifications' : 'Send test notification'}
          </T>
        </Tap>
      )}
      {status === 'empty' && (
        <T kind="small" color={c.muted}>
          Add a U.S. location to receive alerts.
        </T>
      )}
      {blocked && (
        <Tap
          label="Open Android notification settings"
          onPress={() => void Linking.openSettings()}
          style={{ justifyContent: 'center' }}
        >
          <T kind="label" color={c.accent}>
            Notifications blocked · Open Android settings
          </T>
        </Tap>
      )}
      {status === 'error' && (
        <T kind="small" color={c.red}>
          Couldn’t update alerts. Check notification settings and try again.
        </T>
      )}
    </View>
  )
}
