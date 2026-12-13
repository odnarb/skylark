import React, { useCallback, useEffect, useState } from 'react'
import {
  ActivityIndicator,
  BackHandler,
  Platform,
  useColorScheme,
  useWindowDimensions,
  View,
} from 'react-native'
import { StatusBar } from 'expo-status-bar'
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { useFonts } from 'expo-font'
import {
  ChartNoAxesColumnIncreasing,
  MapPin,
  Radar as RadarIcon,
  Settings as Gear,
  Sun,
} from 'lucide-react-native'
import type { Place, Settings } from './src/types'
import { addPlace, initialSettings, loadSettings, saveSettings } from './src/storage'
import { Forecast, Hours } from './src/Forecast'
import { HistoryScreen } from './src/HistoryScreen'
import { Locations, SettingsScreen } from './src/SettingsScreen'
import {
  Action,
  center,
  light,
  night,
  PlaceBar,
  T,
  Tap,
  Theme,
  useTheme,
  type PlaceActions,
} from './src/ui'
import { Radar } from './src/radar'
import { useReport } from './src/useReport'
import { useWeatherAlerts } from './src/WeatherAlerts'

const tabs = { Today: Sun, Radar: RadarIcon, History: ChartNoAxesColumnIncreasing, Settings: Gear }
type Tab = keyof typeof tabs
type Panel = 'search' | 'places' | number | null
const fonts = {
  Regular: require('@expo-google-fonts/dm-sans/400Regular/DMSans_400Regular.ttf'),
  Medium: require('@expo-google-fonts/dm-sans/500Medium/DMSans_500Medium.ttf'),
  Bold: require('@expo-google-fonts/dm-sans/700Bold/DMSans_700Bold.ttf'),
  Heavy: require('@expo-google-fonts/dm-sans/800ExtraBold/DMSans_800ExtraBold.ttf'),
}

// Android draws the system icons over the window. Keep their backdrop solid
// and outside every scroll view, including the forecast and pull-to-refresh.
function AppFrame({ theme, children }: React.PropsWithChildren<{ theme: typeof light }>) {
  return (
    <Theme.Provider value={theme}>
      <StatusBar hidden={false} style={theme.dark ? 'light' : 'dark'} />
      <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: theme.paper }}>
        <View style={{ flex: 1, overflow: 'hidden' }}>{children}</View>
      </SafeAreaView>
    </Theme.Provider>
  )
}

function Navigation({ tab, pick, wide }: { tab: Tab; pick: (t: Tab) => void; wide: boolean }) {
  const c = useTheme()
  const insets = useSafeAreaInsets()
  return (
    <View
      style={[
        {
          borderColor: c.line,
          backgroundColor: c.paper,
          paddingBottom: Math.max(insets.bottom, 6),
          paddingHorizontal: 8,
        },
        wide
          ? { width: 102, borderRightWidth: 1, gap: 12, paddingTop: 26 }
          : { flexDirection: 'row', borderTopWidth: 1, paddingTop: 6 },
      ]}
    >
      {(Object.keys(tabs) as Tab[]).map((name) => {
        const Icon = tabs[name]
        const current = tab === name
        const color = current ? c.accent : c.muted
        return (
          <Tap
            key={name}
            label={name}
            selected={current}
            onPress={() => pick(name)}
            style={[center, !wide && { flex: 1 }]}
          >
            <View
              style={[
                center,
                {
                  borderRadius: 26,
                  overflow: 'hidden',
                  backgroundColor: current ? c.tint : c.paper,
                  width: '94%',
                  maxWidth: 90,
                  paddingVertical: 6,
                  gap: 2,
                },
              ]}
            >
              <Icon color={color} size={24} strokeWidth={current ? 2.5 : 2.15} />
              <T
                kind="label"
                numberOfLines={1}
                adjustsFontSizeToFit
                color={color}
                style={{ fontSize: 13 }}
              >
                {name}
              </T>
            </View>
          </Tap>
        )
      })}
    </View>
  )
}

function PlaceContent({
  tab,
  panel,
  setPanel,
  unit,
  ...actions
}: PlaceActions & {
  tab: Tab
  panel: Panel
  setPanel: (p: Panel) => void
  unit: Settings['unit']
}) {
  const c = useTheme()
  const { place } = actions
  const report = useReport(place, 'weather', tab === 'Today')
  const history = useReport(place, 'history', tab === 'History')
  const timezone = report.data?.timezone || place.timezone
  if (typeof panel === 'number' && report.data)
    return (
      <Hours
        w={report.data}
        stale={report.error || Date.now() - Date.parse(report.data.updatedAt) > 45 * 60000}
        unit={unit}
        start={panel}
        back={() => setPanel(null)}
      />
    )
  if (tab === 'Today')
    return (
      <Forecast
        {...actions}
        weather={report.data}
        loading={report.loading}
        error={report.error}
        unit={unit}
        refresh={report.refresh}
        openHours={setPanel}
      />
    )
  return (
    <View style={{ flex: 1 }}>
      <PlaceBar title={tab} {...actions} />
      {tab === 'Radar' ? (
        <Radar
          place={timezone === place.timezone ? place : { ...place, timezone }}
          dark={c.dark}
          unit={unit}
        />
      ) : (
        <HistoryScreen
          history={history.data}
          loading={history.loading}
          error={history.error}
          unit={unit}
          dark={c.dark}
          refresh={history.refresh}
          timezone={timezone || 'UTC'}
          cachedAt={history.savedAt}
        />
      )}
    </View>
  )
}

function Shell() {
  const [ready, fontError] = useFonts(fonts)
  const [settings, setSettings] = useState<Settings>()
  const alerts = useWeatherAlerts(settings)
  const [saveError, setSaveError] = useState(false)
  const [tab, setTab] = useState<Tab>('Today')
  const [panel, setPanel] = useState<Panel>(null)
  const { width } = useWindowDimensions()
  const device = useColorScheme()
  const insets = useSafeAreaInsets()
  const dark = settings?.theme === 'dark' || (settings?.theme !== 'light' && device === 'dark')
  const c = dark ? night : light
  const wide = width >= 650 && Platform.OS !== 'web'
  useEffect(() => {
    loadSettings()
      .then(setSettings)
      .catch(() => {
        setSettings(initialSettings())
        setSaveError(true)
      })
  }, [])
  function change(next: Settings) {
    setSettings(next)
    void saveSettings(next)
      .then(() => setSaveError(false))
      .catch(() => setSaveError(true))
  }
  const back = useCallback(() => {
    if (panel != null) {
      setPanel(null)
      return true
    }
    if (tab !== 'Today') {
      setTab('Today')
      return true
    }
    return false
  }, [tab, panel])
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', back)
    return () => sub.remove()
  }, [back])
  if ((!ready && !fontError) || !settings)
    return (
      <AppFrame theme={c}>
        <View style={{ flex: 1, backgroundColor: c.sky, justifyContent: 'center' }}>
          <ActivityIndicator size="large" color={c.accent} />
        </View>
      </AppFrame>
    )
  const place = settings.places.find((p) => p.id === settings.currentId)
  const pick = (t: Tab) => {
    setTab(t)
    setPanel(null)
  }
  const search = () => setPanel('search')
  const select = (p: Place) => {
    change(addPlace(settings, p))
    pick(tab === 'Settings' ? 'Today' : tab)
  }
  const choosing = panel === 'places' || panel === 'search'
  const fullscreen = choosing || typeof panel === 'number'
  const nav = !fullscreen && <Navigation tab={tab} wide={wide} pick={pick} />
  return (
    <AppFrame theme={c}>
      <View style={{ flex: 1, backgroundColor: c.soft, alignItems: 'center' }}>
        <View
          style={{
            flex: 1,
            width: '100%',
            maxWidth: wide ? 860 : Platform.OS === 'web' ? 430 : 650,
            backgroundColor: c.paper,
            flexDirection: wide ? 'row' : 'column',
          }}
        >
          {wide && nav}
          <View
            style={{
              flex: 1,
              paddingBottom: fullscreen || wide ? insets.bottom : 0,
            }}
          >
            {choosing ? (
              <Locations settings={settings} back={back} select={select} focus={panel === 'search'} />
            ) : tab === 'Settings' ? (
              <SettingsScreen
                settings={settings}
                change={change}
                add={search}
                select={select}
                alerts={alerts}
              />
            ) : place ? (
              <PlaceContent
                key={place.id}
                place={place}
                tab={tab}
                panel={panel}
                unit={settings.unit}
                search={search}
                switchPlace={() => setPanel('places')}
                setPanel={setPanel}
              />
            ) : (
              <View style={[center, { flex: 1, gap: 18, padding: 20 }]}>
                <MapPin size={34} color={c.accent} />
                <T kind="title">Where’s your weather?</T>
                <Action label="Add a location" onPress={search} />
              </View>
            )}
            {saveError && (
              <Tap
                label="Retry saving settings"
                onPress={() => change(settings)}
                style={[center, { backgroundColor: c.soft }]}
              >
                <T kind="label" color={c.red}>
                  Storage unavailable. Tap to retry saving.
                </T>
              </Tap>
            )}
          </View>
          {!wide && nav}
        </View>
      </View>
    </AppFrame>
  )
}

export default function App() {
  return (
    <SafeAreaProvider>
      <Shell />
    </SafeAreaProvider>
  )
}
