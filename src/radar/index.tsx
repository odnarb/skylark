import { useMemo, useState, useEffect, useLayoutEffect } from 'react'
import {
  ActivityIndicator,
  Image,
  PixelRatio,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
} from 'react-native'
import Animated from 'react-native-reanimated'
import { GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler'
import { useCamera } from './useCamera'
import { MapPin, Minus, Pause, Play, Plus, RefreshCw } from 'lucide-react-native'
import { MapReadings } from './Readings'
import type { Place, Settings } from '../types'
import {
  centerOn,
  detailZoom,
  nearbySite,
  type Site,
  legendUrl,
  maxZoom,
  minZoom,
  margin,
  project,
  scanUrl,
  viewport,
  type Camera,
} from './map'
import { useScans } from './useScans'

type Props = { place: Place; dark: boolean; unit: Settings['unit'] }
const light = {
  ink: '#142B4F',
  surface: '#F6F8FC',
  accent: '#2756CA',
  track: '#C4D1E8',
  muted: '#455C80',
}
const night = {
  ink: '#ECF4FF',
  surface: '#10192D',
  accent: '#9EBFFF',
  track: '#435776',
  muted: '#BDCEEC',
}
const fill = StyleSheet.absoluteFillObject
const webGesture = Platform.OS === 'web' ? { touchAction: 'none' } : {}

function formatTime(time: number, timeZone?: string, withZone = false) {
  const options: Intl.DateTimeFormatOptions = {
    timeZone,
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: withZone ? 'short' : undefined,
  }
  try {
    return new Date(time).toLocaleTimeString('en-US', options)
  } catch {
    return new Date(time).toISOString().slice(11, 16) + ' UTC'
  }
}

export function Radar(props: Props) {
  return <RadarView key={props.place.id} {...props} />
}

function RadarView({ place, dark, unit }: Props) {
  const colors = dark ? night : light
  const home = useMemo(() => centerOn(place), [place.lat, place.lon])
  const [size, setSize] = useState({ width: 0, height: 0, fullHeight: 0 })
  const { camera, point, motion, gesture, changeZoom } = useCamera(home, size)
  const atHome = point.x === home.x && point.y === home.y
  const padded = useMemo(
    () => ({ width: size.width + 2 * margin, height: size.fullHeight + 2 * margin }),
    [size.width, size.fullHeight],
  )
  const [revision, setRevision] = useState(0)
  const [tileError, setTileError] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [selected, setSelected] = useState<number | null>(null)
  const [loaded, setLoaded] = useState<Set<string>>(new Set())
  const [broken, setBroken] = useState<string>()
  const map = useMemo(() => viewport(camera, home, padded), [camera, home, padded])
  const [preferLocal, setPreferLocal] = useState(true)
  const [rejected, setRejected] = useState<Site>()
  const site = useMemo(() => (map.region ? nearbySite(camera) : undefined), [map.region, camera])
  const tryLocal = preferLocal && site !== rejected ? site : undefined
  const { frames, failed, active, layer, localUnavailable } = useScans(map.region, tryLocal, revision)
  const local = !!site && layer === site
  const fallback = !!site && preferLocal && (site === rejected || localUnavailable)
  const density = PixelRatio.get()
  const last = frames.length - 1
  const index = selected == null ? last : Math.min(selected, last)
  const next = index === last ? 0 : index + 1
  const sources = useMemo(() => {
    if (!layer || !size.width || !size.fullHeight) return []
    return frames.map((t) => scanUrl(layer, t, map.bbox, padded, camera.zoom, density))
  }, [layer, map.bbox, size.width, size.fullHeight, padded, frames, camera.zoom, density])
  const current = sources[index]
  const brokenFrame = !!broken && sources.includes(broken)
  const [width, setWidth] = useState(0)
  const [shown, setShown] = useState<{
    url: string
    time: number
    camera: Camera
    layer: typeof layer
  }>()
  // Returning to a still-mounted previous image won't fire a second onLoad.
  const ready = loaded.has(current) || (!!current && shown?.url === current)
  const [request, setRequest] = useState('')
  useLayoutEffect(() => {
    setLoaded(new Set())
    setBroken(undefined)
  }, [map.bbox, layer, revision])
  useEffect(() => {
    setTileError(false)
    // Debounce new WMS requests on a long drag. USGS tiles can fill in immediately.
    const timer = setTimeout(() => setRequest(map.bbox), 125)
    return () => clearTimeout(timer)
  }, [map.bbox, revision])
  useLayoutEffect(() => {
    if (ready) setShown({ url: current, time: frames[index], camera, layer })
    else
      setShown((previous) =>
        previous?.time === frames[index] && previous?.layer === layer ? previous : undefined,
      )
  }, [ready, current, frames, index, camera, layer])
  // Keep the same mounted image, registered to its original geographic extent,
  // until the replacement arrives. Never show an old time as a newer scan.
  const retained =
    !ready && !brokenFrame && shown?.layer === layer && shown?.time === frames[index] ? shown : undefined
  const scans =
    request === map.bbox
      ? sources.filter((url, i) => i === index || (playing && active && i === next) || loaded.has(url))
      : []
  if (shown && (retained || shown.url === current) && !scans.includes(shown.url)) scans.push(shown.url)

  // Load one scan ahead. Close-ups keep a small decoded frame window.
  useEffect(() => {
    if (!active || !playing || last < 1 || !ready || !loaded.has(sources[next])) return
    const timer = setTimeout(() => setSelected(next), index === last ? 1150 : 550)
    return () => clearTimeout(timer)
  }, [active, playing, last, index, ready, loaded, sources, next])

  function refresh() {
    setRejected(undefined)
    setShown(undefined)
    setRevision((n) => n + 1)
    setPlaying(false)
    setSelected(null)
  }

  function seek(i: number) {
    setPlaying(false)
    setSelected(Math.max(0, Math.min(i, last)))
  }
  function scrub(event: GestureResponderEvent) {
    if (width && last > 0) seek(Math.round(((event.nativeEvent.locationX - 8) / (width - 16)) * last))
  }

  const delayed = Date.now() - frames[last] > 20 * 60000
  const clock = (i: number, zone = false) =>
    frames[i] ? formatTime(frames[i], place.timezone, zone) : '—'
  const message = !map.region
    ? 'Outside NOAA radar coverage'
    : brokenFrame
      ? 'Scan unavailable. Tap to retry.'
      : failed && !frames.length
        ? 'Radar unavailable. Tap to retry.'
        : tileError
          ? 'Map incomplete. Tap to retry.'
          : failed || delayed
            ? `${clock(index, true)} · Delayed`
            : ''
  const stamp = message || (ready ? clock(index, true) : 'Loading radar…')
  const label = { color: colors.muted, fontFamily: 'Medium', fontSize: 12 }
  const surface = { backgroundColor: colors.surface }
  const PlayIcon = playing ? Pause : Play
  return (
    <View style={[styles.flex, surface]}>
      <View
        style={[styles.flex, styles.clip, { backgroundColor: dark ? '#223755' : '#E6EDF8' }]}
        onLayout={({ nativeEvent: { layout } }) =>
          setSize((previous) => {
            const width = Math.round(layout.width),
              height = Math.round(layout.height)
            // Keep the same image dimensions when a map detail expands below it.
            const fullHeight = width === previous.width ? Math.max(previous.fullHeight, height) : height
            return previous.width === width && previous.height === height
              ? previous
              : { width, height, fullHeight }
          })
        }
      >
        <GestureHandlerRootView style={styles.gesture}>
          <GestureDetector gesture={gesture} touchAction="none">
            <View style={styles.flex} collapsable={false}>
              <Animated.View
                pointerEvents="none"
                style={[styles.stage, padded, { top: (size.height - padded.height) / 2 }, motion]}
              >
                <View style={[fill, { transform: project(camera, home) }]}>
                  <View
                    renderToHardwareTextureAndroid={padded.width * padded.height < 1100000}
                    style={[fill, dark ? styles.darkMap : styles.lightMap]}
                  >
                    {size.width > 0 &&
                      map.tiles.map(({ url, ...position }) => (
                        <Image
                          key={revision + url}
                          source={{ uri: url }}
                          fadeDuration={0}
                          style={[styles.tile, position]}
                          onError={() => setTileError(true)}
                        />
                      ))}
                  </View>
                  {scans.map((url) => {
                    const old = url === retained?.url
                    // Smooth the remaining stair steps at the boundary with
                    // transparent pixels. Keep this below one radar sample
                    // and leave the topographic map and text unfiltered.
                    const zoom = old ? retained.camera.zoom : camera.zoom
                    const edge = zoom < detailZoom ? 0 : (local ? 1.6 : 2.5) * 2 ** (zoom - maxZoom)
                    return (
                      <Image
                        key={revision + url}
                        source={{ uri: url }}
                        blurRadius={edge}
                        resizeMode="stretch"
                        fadeDuration={0}
                        style={[
                          fill,
                          { opacity: old || (url === current && ready) ? 0.85 : 0 },
                          old && { transform: project(retained.camera, camera) },
                        ]}
                        onLoad={() => {
                          if (!old)
                            setLoaded((previous) => {
                              const keep = Array.from(previous).filter(
                                (s) => sources.includes(s) && s !== url,
                              )
                              const cap = camera.zoom >= detailZoom ? 3 : 11
                              return new Set([...keep.slice(1 - cap), url])
                            })
                        }}
                        onError={() => {
                          if (!old) {
                            if (local && site) {
                              setRejected(site)
                              return
                            }
                            setBroken(url)
                            setPlaying(false)
                          }
                        }}
                      />
                    )
                  })}
                  <View style={[styles.marker, map.marker]} accessibilityLabel={place.name} />
                </View>
              </Animated.View>
            </View>
          </GestureDetector>
        </GestureHandlerRootView>
        {!atHome && (
          <View
            style={[styles.pin, styles.passThrough]}
            accessible
            accessibilityLabel="Conditions at the map center"
          >
            <MapPin size={27} strokeWidth={1.8} color="white" fill="#142B4F" />
          </View>
        )}

        <View style={[styles.rail, surface]}>
          {[
            {
              name: 'Zoom in',
              Icon: Plus,
              run: () => changeZoom(2),
              disabled: camera.zoom >= maxZoom,
            },
            {
              name: 'Zoom out',
              Icon: Minus,
              run: () => changeZoom(0.5),
              disabled: camera.zoom <= minZoom,
            },
          ].map(({ name, Icon, run, disabled }) => (
            <Pressable
              key={name}
              onPress={run}
              accessibilityRole="button"
              accessibilityLabel={name}
              disabled={disabled}
              style={({ pressed }) => [styles.button, { opacity: disabled ? 0.3 : pressed ? 0.55 : 1 }]}
            >
              <Icon color={colors.ink} size={22} />
            </Pressable>
          ))}
        </View>
        <Pressable
          style={[styles.stamp, surface]}
          onPress={refresh}
          accessibilityRole="button"
          accessibilityLabel={`${stamp}. Refresh radar`}
        >
          {message || ready ? (
            <RefreshCw size={17} color={colors.accent} />
          ) : (
            <ActivityIndicator size="small" color={colors.accent} />
          )}
          <Text style={[styles.time, { color: colors.ink }]}>{stamp}</Text>
        </Pressable>
        <View pointerEvents="box-none" style={styles.tools}>
          {site && (
            <View style={[styles.switcher, surface]}>
              {['Regional', 'Local'].map((name, i) => {
                const selected = local === (i === 1)
                return (
                  <Pressable
                    key={name}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    accessibilityLabel={i === 0 ? 'Regional radar' : 'Local radar ' + site.slice(5)}
                    onPress={() => {
                      setPreferLocal(i === 1)
                      if (i === 1 && fallback) refresh()
                    }}
                    style={({ pressed }) => [
                      styles.choice,
                      {
                        backgroundColor: selected ? colors.accent : colors.surface,
                        opacity: pressed ? 0.7 : 1,
                      },
                    ]}
                  >
                    <Text
                      style={[styles.choiceLabel, { color: selected ? colors.surface : colors.ink }]}
                    >
                      {name}
                    </Text>
                  </Pressable>
                )
              })}
            </View>
          )}
          {!atHome && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Recenter map"
              onPress={() => changeZoom()}
              style={({ pressed }) => [surface, styles.recenter, { opacity: pressed ? 0.7 : 1 }]}
            >
              <Text style={[styles.choiceLabel, { color: colors.ink }]}>Recenter</Text>
            </Pressable>
          )}
        </View>
        <Text style={[label, styles.credit, surface]}>
          {local && site
            ? 'NOAA ' + site.slice(5) + ' · May include ground echoes'
            : (fallback ? 'Local unavailable · ' : '') + 'NOAA MRMS'}{' '}
          · USGS Topo
        </Text>
      </View>

      <MapReadings
        unit={unit}
        point={point}
        place={place}
        atHome={atHome}
        active={active}
        revision={revision}
      />
      <View style={styles.panel}>
        <View style={styles.row}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={playing ? 'Pause radar' : 'Play radar'}
            disabled={last < 1 || brokenFrame}
            onPress={() => setPlaying((v) => !v)}
            style={({ pressed }) => [
              styles.button,
              {
                borderRadius: 24,
                backgroundColor: colors.accent,
                opacity: last < 1 || brokenFrame ? 0.35 : pressed ? 0.7 : 1,
              },
            ]}
          >
            <PlayIcon size={20} color={colors.surface} fill={colors.surface} />
          </Pressable>
          <View style={styles.flex}>
            <View
              accessibilityRole="adjustable"
              accessibilityLabel="Radar frame"
              accessibilityValue={{ text: clock(index) }}
              accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
              onAccessibilityAction={(e) =>
                seek(index + (e.nativeEvent.actionName === 'increment' ? 1 : -1))
              }
              style={styles.slider}
              onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
              onStartShouldSetResponder={() => last > 0}
              onResponderGrant={scrub}
              onResponderMove={scrub}
            >
              <View style={[styles.track, styles.passThrough, { backgroundColor: colors.track }]}>
                <View
                  style={[
                    styles.progress,
                    { backgroundColor: colors.accent, width: `${last > 0 ? (index / last) * 100 : 0}%` },
                  ]}
                >
                  <View style={[styles.thumb, { backgroundColor: colors.accent }]} />
                </View>
              </View>
            </View>
            <View style={styles.ends}>
              <Text style={label}>{clock(0)}</Text>
              <Text style={label}>{clock(last)}</Text>
            </View>
          </View>
        </View>
        <View style={styles.key}>
          <Text style={label}>Weak</Text>
          <View style={styles.legend}>
            {layer && (
              <Image
                source={{ uri: legendUrl(layer) }}
                resizeMode="stretch"
                style={styles.ramp}
                accessibilityLabel="NOAA radar reflectivity intensity"
              />
            )}
          </View>
          <Text style={label}>Strong</Text>
        </View>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  gesture: { ...fill, ...webGesture },
  passThrough: { pointerEvents: 'none' },
  clip: { overflow: 'hidden' },
  stage: { position: 'absolute', left: -margin },
  tile: { position: 'absolute' },
  darkMap: { opacity: 0.8, filter: 'grayscale(0.9) invert(0.85)' },
  lightMap: { opacity: 0.85, filter: 'grayscale(0.65)' },
  marker: {
    position: 'absolute',
    margin: -9,
    height: 18,
    width: 18,
    borderRadius: 9,
    borderWidth: 3,
    borderColor: 'white',
    backgroundColor: '#2352CD',
    elevation: 4,
  },
  pin: { position: 'absolute', top: '50%', left: '50%', marginLeft: -13.5, marginTop: -25 },
  tools: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 25,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  switcher: { flexDirection: 'row', borderRadius: 26, padding: 3, elevation: 3 },
  choice: {
    paddingHorizontal: 13,
    minHeight: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 23,
  },
  choiceLabel: { fontFamily: 'Bold', fontSize: 13 },
  recenter: {
    marginLeft: 'auto',
    borderRadius: 24,
    paddingHorizontal: 15,
    minHeight: 48,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 3,
  },
  rail: { position: 'absolute', top: 14, right: 14, borderRadius: 15, elevation: 3 },
  button: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  stamp: {
    position: 'absolute',
    left: 14,
    top: 14,
    borderRadius: 15,
    paddingHorizontal: 14,
    minHeight: 48,
    maxWidth: '69%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    elevation: 3,
  },
  time: { fontFamily: 'Bold', fontSize: 14, flexShrink: 1, fontVariant: ['tabular-nums'] },
  credit: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    paddingHorizontal: 7,
    paddingVertical: 3,
    fontSize: 10,
  },
  panel: { paddingHorizontal: 22, paddingTop: 6, paddingBottom: 16, gap: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 18 },
  slider: { height: 48, justifyContent: 'center', paddingHorizontal: 8, ...webGesture },
  track: { height: 5, borderRadius: 4 },
  progress: { height: 5, borderRadius: 4, justifyContent: 'center' },
  thumb: { position: 'absolute', right: -8, borderRadius: 8, height: 16, width: 16 },
  ends: { marginTop: -8, flexDirection: 'row', justifyContent: 'space-between' },
  key: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  // NOAA's official 500×30 legend has the reflectivity ramp in its first 10 rows.
  legend: { flex: 1, height: 9, borderRadius: 5, overflow: 'hidden' },
  ramp: { width: '100%', height: 27 },
})
