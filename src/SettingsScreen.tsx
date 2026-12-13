import React, { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Linking, ScrollView, TextInput, View } from 'react-native'
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Crosshair,
  ExternalLink,
  House,
  MapPin,
  MinusCircle,
  Moon,
  Plus,
  Search,
  Sun,
  X,
  type LucideIcon,
} from 'lucide-react-native'
import type { Place, Settings } from './types'
import { AlertsSetting, type AlertsStatus } from './WeatherAlerts'
import licenses from './notices.json'
import { defaultPlace, locate, removePlace, searchPlaces } from './storage'
import { center, Logo, placeText, row, Rule, spread, T, Tap, useTheme } from './ui'

type Prefs = { settings: Settings; change: (s: Settings) => void }
function Section({ children }: { children: string }) {
  return (
    <T kind="title" style={{ marginTop: 24, marginBottom: 10 }}>
      {children}
    </T>
  )
}

function Selector<V extends string>({
  items,
  value,
  choose,
}: {
  items: [V, string, LucideIcon?][]
  value: V
  choose: (v: V) => void
}) {
  const c = useTheme()
  return (
    <View style={[row, { backgroundColor: c.soft, padding: 4, borderRadius: 24 }]}>
      {items.map(([v, label, Icon]) => {
        const selected = v === value
        const ink = selected ? c.inverse : c.ink
        return (
          <Tap
            key={v}
            selected={selected}
            label={label}
            onPress={() => choose(v)}
            style={[
              row,
              center,
              {
                backgroundColor: selected ? c.accent : 'transparent',
                borderRadius: 21,
                gap: 5,
                flex: 1,
                paddingHorizontal: 4,
              },
            ]}
          >
            {Icon && <Icon color={ink} size={17} />}
            <T kind="label" color={ink} style={{ flexShrink: 1, textAlign: 'center' }}>
              {label}
            </T>
          </Tap>
        )
      })}
    </View>
  )
}

function PackageNotice({ name, version, notices }: (typeof licenses.packages)[number]) {
  const c = useTheme()
  const [open, setOpen] = useState(false)
  return (
    <View>
      <Tap
        label={name + ' ' + version + ' license'}
        expanded={open}
        onPress={() => setOpen(!open)}
        style={[spread, { gap: 8 }]}
      >
        <T kind="label" style={{ flex: 1 }}>
          {name}
        </T>
        <T kind="small" color={c.muted}>
          {version}
        </T>
        <ChevronRight
          size={16}
          color={c.muted}
          style={{ transform: [{ rotate: open ? '90deg' : '0deg' }] }}
        />
      </Tap>
      {open &&
        notices.map((index) => (
          <T key={index} kind="small" selectable style={{ lineHeight: 21, marginBottom: 16 }}>
            {licenses.texts[index]}
          </T>
        ))}
    </View>
  )
}

function OpenSourceNotices() {
  const c = useTheme()
  const [open, setOpen] = useState(false)
  return (
    <View>
      <Rule />
      <Tap
        label="Open-source notices"
        expanded={open}
        onPress={() => setOpen(!open)}
        style={[spread, { minHeight: 56 }]}
      >
        <T kind="main" style={{ flexShrink: 1 }}>
          Open-source notices
        </T>
        <ChevronRight
          size={21}
          color={c.muted}
          style={{ transform: [{ rotate: open ? '90deg' : '0deg' }] }}
        />
      </Tap>
      {open && licenses.packages.map((pkg) => <PackageNotice key={pkg.name} {...pkg} />)}
    </View>
  )
}

function Sources() {
  const c = useTheme()
  const [show, setShow] = useState(false)
  const sources = [
    ['NWS stations and hourly forecasts', 'https://www.weather.gov/documentation/services-web-api'],
    ['NOAA GFS via Open-Meteo', 'https://open-meteo.com/en/docs/gfs-api'],
    ['Previous model runs via Open-Meteo', 'https://open-meteo.com/en/docs/previous-runs-api'],
    ['NOAA regional and local radar', 'https://opengeo.ncep.noaa.gov/geoserver/www/index.html'],
    ['USGS Topo maps', 'https://apps.nationalmap.gov/services/'],
    ['Watches and warnings from NWS', 'https://www.weather.gov/documentation/services-web-alerts'],
    ['Air quality from CAMS via Open-Meteo', 'https://open-meteo.com/en/docs/air-quality-api'],
    ['Ambee forecasts via Pollen Monitor', 'https://www.pollenmonitor.dev/docs/api'],
    ['Places from Open-Meteo and GeoNames', 'https://open-meteo.com/en/docs/geocoding-api'],
    ['Open-Meteo data license · CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/'],
  ]
  return (
    <View style={{ marginTop: 28 }}>
      <Rule />
      <Tap
        label="Weather sources and privacy"
        expanded={show}
        onPress={() => setShow(!show)}
        style={[spread, { minHeight: 64 }]}
      >
        <T kind="main">Data sources & privacy</T>
        <ChevronRight
          size={21}
          color={c.muted}
          style={{ transform: [{ rotate: show ? '90deg' : '0deg' }] }}
        />
      </Tap>
      {show && (
        <>
          <T kind="small" color={c.muted} style={{ lineHeight: 21, marginBottom: 8 }}>
            Saved places and recent weather stay on this device. Place names go to Open-Meteo for search.
            Weather and map services receive the area you select. GPS saves a fixed spot only when you ask.
            With alerts on, Skylark checks saved coordinates with the National Weather Service in the background.
          </T>
          <T kind="small" color={c.muted} style={{ lineHeight: 21, marginBottom: 8 }}>
            Hourly forecasts favor the National Weather Service. Daily forecasts use NOAA’s GFS model
            when available. Temperatures are rounded and grouped by local date.
          </T>
          {sources.map(([name, url]) => (
            <Tap key={url} label={name} onPress={() => void Linking.openURL(url)} style={spread}>
              <T kind="label" color={c.accent} style={{ flexShrink: 1 }}>
                {name}
              </T>
              <ExternalLink size={16} color={c.accent} />
            </Tap>
          ))}
          <OpenSourceNotices />
        </>
      )}
      <View style={[row, center, { gap: 8, marginTop: 22 }]}>
        <Logo size={34} />
        <T kind="main">Skylark</T>
        <T kind="small" color={c.muted}>
          1.0
        </T>
      </View>
    </View>
  )
}

export function SettingsScreen({
  settings,
  change,
  alerts,
  add,
  select,
}: Prefs & { add: () => void; select: (p: Place) => void; alerts: AlertsStatus }) {
  const c = useTheme()
  const [removing, setRemoving] = useState('')
  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: 40 }}>
      <T kind="display" accessibilityRole="header">
        Settings
      </T>
      <View style={[spread, { marginTop: 20, marginBottom: 4 }]}>
        <T kind="title">Locations</T>
        <Tap
          label="Add location"
          onPress={add}
          style={[
            row,
            center,
            { gap: 4, paddingHorizontal: 14, borderRadius: 25, backgroundColor: c.tint },
          ]}
        >
          <Plus color={c.accent} size={18} strokeWidth={2.5} />
          <T kind="main" color={c.accent}>
            Add
          </T>
        </Tap>
      </View>
      <T kind="small" color={c.muted} style={{ lineHeight: 21, marginBottom: 12 }}>
        {settings.places.length
          ? 'Tap the house to choose where Skylark starts.'
          : 'Add a city, coordinates, or your GPS location.'}
      </T>
      <Rule />
      {settings.places.map((p) => {
        const home = settings.defaultId === p.id
        return (
          <View key={p.id}>
            {removing === p.id ? (
              <View style={{ paddingVertical: 12 }}>
                <T kind="main">Remove {placeText(p)}?</T>
                <View style={[row, { justifyContent: 'flex-end', gap: 18 }]}>
                  <Tap label="Cancel" onPress={() => setRemoving('')} style={center}>
                    <T kind="main">Cancel</T>
                  </Tap>
                  <Tap
                    label="Confirm removal"
                    style={center}
                    onPress={() => {
                      change(removePlace(settings, p.id))
                      setRemoving('')
                    }}
                  >
                    <T kind="main" color={c.red}>
                      Remove
                    </T>
                  </Tap>
                </View>
              </View>
            ) : (
              <View style={[row, { gap: 8, minHeight: 76 }]}>
                <Tap
                  label={'Open ' + placeText(p)}
                  onPress={() => select(p)}
                  style={{ flex: 1, justifyContent: 'center', paddingVertical: 8, gap: 3 }}
                >
                  <T kind="main">{placeText(p)}</T>
                  <T kind="small" color={c.muted}>
                    {home
                      ? 'Startup location'
                      : p.id === settings.currentId
                        ? 'Viewing now'
                        : p.region || 'Saved location'}
                  </T>
                </Tap>
                <Tap
                  label={'Start in ' + p.name}
                  selected={home}
                  onPress={() => change(defaultPlace(settings, p.id))}
                  style={[center, { borderRadius: 24, backgroundColor: home ? c.tint : undefined }]}
                >
                  <House
                    size={21}
                    color={home ? c.accent : c.muted}
                    fill={home ? c.tint : 'transparent'}
                  />
                </Tap>
                <Tap label={'Remove ' + p.name} onPress={() => setRemoving(p.id)} style={center}>
                  <MinusCircle size={22} color={c.red} />
                </Tap>
              </View>
            )}
            <Rule />
          </View>
        )
      })}
      <AlertsSetting status={alerts} settings={settings} change={change} />
      <Section>Appearance</Section>
      <Selector
        value={settings.theme}
        items={[
          ['system', 'System'],
          ['light', 'Light', Sun],
          ['dark', 'Dark', Moon],
        ]}
        choose={(theme) => change({ ...settings, theme })}
      />
      <Section>Temperature</Section>
      <Selector
        value={settings.unit}
        items={[
          ['F', '°F  Fahrenheit'],
          ['C', '°C  Celsius'],
        ]}
        choose={(unit) => change({ ...settings, unit })}
      />
      <Sources />
    </ScrollView>
  )
}

type SearchProps = { settings: Settings; back: () => void; select: (p: Place) => void; focus: boolean }
export function Locations({ settings, back, select, focus }: SearchProps) {
  const c = useTheme()
  const [query, setQuery] = useState('')
  const [hits, setHits] = useState<Place[]>([])
  const [busy, setBusy] = useState(false)
  const [gps, setGps] = useState(false)
  const [error, setError] = useState('')
  const mounted = useRef(true)
  const search = query.trim().length >= 2
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  useEffect(() => {
    setHits([])
    setError('')
    setBusy(search)
    if (!search) return
    const request = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const matches = await searchPlaces(query, request.signal)
        if (!request.signal.aborted) setHits(matches)
      } catch (e) {
        if (!request.signal.aborted) setError((e as Error).message)
      } finally {
        if (!request.signal.aborted) setBusy(false)
      }
    }, 360)
    return () => {
      clearTimeout(timer)
      request.abort()
    }
  }, [query, search])
  async function gpsFix() {
    setGps(true)
    setError('')
    try {
      const location = await locate()
      if (mounted.current) select(location)
    } catch (e) {
      if (mounted.current) setError((e as Error).message)
    } finally {
      if (mounted.current) setGps(false)
    }
  }
  const results = search ? hits : settings.places
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ padding: 18, paddingTop: 8 }}
    >
      <View style={[row, { marginLeft: -10, marginBottom: 12, gap: 6 }]}>
        <Tap label="Back" onPress={back} style={center}>
          <ArrowLeft color={c.ink} />
        </Tap>
        <T accessibilityRole="header" kind="title">
          {focus ? 'Add location' : 'Locations'}
        </T>
      </View>
      <View style={[row, { backgroundColor: c.soft, borderRadius: 26, paddingLeft: 16, gap: 8 }]}>
        <Search color={c.muted} size={21} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="City, ZIP or coordinates"
          autoFocus={focus}
          accessibilityLabel="Search locations"
          placeholderTextColor={c.muted}
          returnKeyType="search"
          autoCorrect={false}
          style={{ fontFamily: 'Medium', fontSize: 16, color: c.ink, flex: 1, minHeight: 54 }}
        />
        {!!query && (
          <Tap label="Clear search" onPress={() => setQuery('')} style={center}>
            <X size={19} color={c.ink} />
          </Tap>
        )}
      </View>
      <Tap
        label="Use GPS location"
        disabled={gps}
        onPress={gpsFix}
        style={[row, { gap: 14, minHeight: 64, paddingLeft: 6 }]}
      >
        {gps ? <ActivityIndicator color={c.accent} /> : <Crosshair size={23} color={c.accent} />}
        <T kind="main" color={c.accent}>
          {gps ? 'Finding your location…' : 'Use GPS location'}
        </T>
      </Tap>
      <Rule />
      {!!error && (
        <T color={c.red} accessibilityRole="alert" style={{ marginTop: 18 }}>
          {error}
        </T>
      )}
      <Section>{search ? 'Search results' : 'Saved locations'}</Section>
      {busy ? (
        <ActivityIndicator color={c.accent} style={{ margin: 20 }} />
      ) : (
        results.map((p) => {
          const current = p.id === settings.currentId
          const saved = settings.places.some((x) => x.id === p.id)
          const Icon = current ? Check : saved ? ChevronRight : Plus
          return (
            <Tap
              key={p.id}
              label={(saved ? 'Open ' : 'Add ') + placeText(p)}
              onPress={() => select(p)}
              style={[row, { minHeight: 66, paddingHorizontal: 4, gap: 12 }]}
            >
              <MapPin color={c.muted} size={21} />
              <View style={{ flex: 1 }}>
                <T kind="main">{p.name}</T>
                <T kind="small" color={c.muted}>
                  {p.region}
                  {p.country === 'US' ? ' · US' : ''}
                  {p.id === settings.defaultId ? ' · Home' : ''}
                  {results.some((r) => r.id !== p.id && r.name === p.name && r.region === p.region)
                    ? ' · ' + p.lat.toFixed(3) + ', ' + p.lon.toFixed(3)
                    : ''}
                </T>
              </View>
              <Icon color={c.accent} size={22} />
            </Tap>
          )
        })
      )}
      {!busy && !error && !results.length && (
        <T color={c.muted}>
          {search
            ? 'No matching places. Try the city name or ZIP.'
            : 'Search above to save your first location.'}
        </T>
      )}
      <T kind="small" color={c.muted} style={{ lineHeight: 21, marginVertical: 24 }}>
        Search U.S. cities and landmarks or enter a point like 41.88, −87.63. Choosing a result saves it
        on this device. GPS saves your current spot once.
      </T>
    </ScrollView>
  )
}
