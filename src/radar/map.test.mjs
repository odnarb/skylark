import test from 'node:test'
import assert from 'node:assert/strict'
import {
  centerOn,
  capabilitiesUrl,
  nearbySite,
  usableLocal,
  legendUrl,
  coordinates,
  glide,
  margin,
  maxZoom,
  minZoom,
  needsWindow,
  pan,
  project,
  regionAt,
  scanTimes,
  scanUrl,
  viewport,
  world,
} from './map.ts'

const denver = centerOn({ lat: 39.7392, lon: -104.9903 })
const size = { width: 390, height: 500 }

test('close-up radar uses nearby NOAA sites and does not choose a distant radar', () => {
  const chicago = centerOn({ lat: 41.8781, lon: -87.6298 })
  assert.equal(nearbySite(chicago), undefined)
  assert.equal(nearbySite({ ...chicago, zoom: 10 }), 'site:KLOT')
  assert.equal(nearbySite({ ...centerOn({ lat: 30.1247, lon: -93.2283 }), zoom: 11 }), 'site:KLCH')
  assert.equal(nearbySite({ ...centerOn({ lat: 43.5, lon: -125.5 }), zoom: 11 }), undefined)
  assert.equal(nearbySite({ ...centerOn({ lat: 21.9, lon: -159.5 }), zoom: 11 }), 'site:PHKI')
})

test('each zoom requests a fresh geographic crop and closeups resample at display density', () => {
  const t = Date.parse('2026-12-12T17:45:18Z')
  const bbox = (zoom) => viewport({ ...denver, zoom }, denver, size).bbox
  const standard = new URL(scanUrl('conus', t, bbox(9), size, 9, 3))
  const close = new URL(scanUrl('site:KFTG', t, bbox(11), size, 11, 3))
  assert.notEqual(standard.searchParams.get('bbox'), close.searchParams.get('bbox'))
  assert.equal(close.searchParams.get('interpolations'), 'bilinear')
  assert.equal(standard.searchParams.get('interpolations'), 'bilinear')
  assert.equal(close.searchParams.get('time'), new Date(t).toISOString())
  assert.equal(close.searchParams.get('layers'), 'kftg_sr_bref')
  assert.equal(close.searchParams.get('format'), 'image/png8')
  assert.equal(close.searchParams.get('width'), '1170')
  assert.equal(close.searchParams.get('height'), '1500')
  assert.equal(new URL(capabilitiesUrl('site:KFTG')).pathname, close.pathname)
  assert.equal(new URL(legendUrl('site:KFTG')).searchParams.get('layer'), 'kftg_sr_bref')
  const big = new URL(scanUrl('site:KFTG', t, bbox(11), { width: 1200, height: 1800 }, 11, 3))
    .searchParams
  assert.ok(+big.get('height') <= 1536)
  assert.ok(+big.get('height') * +big.get('width') <= 1802000)
})

test('regional fallback rejects empty, stale or implausibly future station data', () => {
  const now = Date.parse('2026-12-12T17:51:00Z')
  const ticks = [now - 10 * 60000, now - 5 * 60000]
  assert.equal(usableLocal(ticks, now), true)
  assert.equal(usableLocal(ticks, now + 11 * 60000), false)
  assert.equal(usableLocal(ticks, now - 20 * 60000), false)
  assert.equal(usableLocal([], now), false)
})

test('short pans reuse a padded window while longer drags load before its edge', () => {
  const chicago = centerOn({ lat: 41.8781, lon: -87.6298 })
  const padded = { width: size.width + margin * 2, height: size.height + margin * 2 }
  const map = viewport(chicago, chicago, padded)
  const near = pan(chicago, 78, -81)
  const far = pan(near, 58, -60)
  assert.equal(needsWindow(near, chicago), false)
  assert.equal(needsWindow(far, chicago), true)
  assert.equal(needsWindow(pan(chicago, 0, 0, 2), chicago), true)
  assert.ok(map.marker.left + 136 >= size.width && map.marker.top - 141 > size.height / 2)
  assert.ok(Math.abs(coordinates(chicago).lat - 41.8781) < 1e-7)
  assert.ok(Math.abs(coordinates(chicago).lon + 87.6298) < 1e-7)
})

test('the previous radar image stays geographically registered across drags, reloading, and zoom', () => {
  const old = pan(denver, 47, -42)
  const grid = pan(old, 177, 105, 2)
  const live = pan(grid, -59, 78, 0.85)
  function apply(input, transforms) {
    return input * transforms[2].scale + transforms[0].translateX
  }
  const landmark = denver.x + 0.001
  let pixel = (landmark - old.x) * world(old.zoom)
  pixel = apply(pixel, project(old, grid))
  pixel = apply(pixel, project(grid, denver))
  pixel = apply(pixel, project(denver, live))
  assert.ok(Math.abs(pixel - (landmark - live.x) * world(live.zoom)) < 0.00001)
})

test('a slow release stops, a flick glides in its original direction within a fixed distance', () => {
  assert.equal(glide(0, 0), null)
  assert.equal(glide(-20, 40), null)
  assert.equal(glide(NaN, 900), null)
  const fling = glide(8000, -6000)
  assert.ok(Math.hypot(fling.dx, fling.dy) < margin)
  assert.ok(fling.duration <= 330)
  assert.ok(Math.abs(fling.dx / fling.dy + 4 / 3) < 1e-8)
  const gentle = glide(500, 0)
  assert.equal((gentle.dx * 3000) / gentle.duration, 500)
})

test('the same Denver point aligns with the base map, WMS image and marker', () => {
  const { marker, tiles, bbox, region } = viewport(denver, denver, size)
  assert.equal(region, 'conus')
  assert.deepEqual(marker, { left: 195, top: 250 })
  const tile = tiles.find((t) => t.url.endsWith('/8/97/53'))
  assert.ok(tile.left <= marker.left && tile.left + tile.width > marker.left)
  assert.ok(tile.top <= marker.top && tile.top + tile.height > marker.top)
  const [west, south, east, north] = bbox.split(',').map(Number)
  assert.ok(Math.abs((east + west) / 2 - -11687466.7) < 1)
  assert.ok(Math.abs((north + south) / 2 - 4828115.6) < 1)
  assert.ok(Math.abs((east - west) / (north - south) - size.width / size.height) < 0.001)
})

test('dragging moves the marker with the map and zoom is bounded', () => {
  assert.deepEqual(viewport(pan(denver, -15, 50), denver, size).marker, { left: 180, top: 300 })
  assert.equal(pan(denver, 0, 0, 0.01).zoom, minZoom)
  assert.equal(pan(denver, 0, 0, 100).zoom, maxZoom)
})

test('regional coverage excludes places without an appropriate mosaic', () => {
  assert.equal(regionAt({ lat: 61.21, lon: -149.9 }), 'alaska')
  assert.equal(regionAt({ lat: 18.47, lon: -66.11 }), 'carib')
  assert.equal(regionAt({ lat: 21.31, lon: -157.85 }), 'hawaii')
  assert.equal(regionAt({ lat: 13.52, lon: 144.8 }), 'guam')
  assert.equal(regionAt({ lat: 51.5, lon: -0.12 }), undefined)
})

test('only advertised NOAA timestamps are used for playback, including across midnight', () => {
  const stamps = [
    '2026-05-01T21:30:20Z',
    '2026-05-01T23:58:40Z',
    '2026-05-02T00:02:01Z',
    '2026-05-02T00:05:05Z',
  ]
  const times = scanTimes(`<Dimension name="time" units="ISO8601">\n${stamps.join(',')}\n</Dimension>`)
  assert.deepEqual(times, [Date.parse(stamps[1]), Date.parse(stamps[3])])
  assert.throws(() => scanTimes('<ServiceException/>'))
  const url = new URL(scanUrl('conus', times[1], viewport(denver, denver, size).bbox, size))
  assert.equal(url.searchParams.get('time'), '2026-05-02T00:05:05.000Z')
  assert.equal(url.searchParams.get('crs'), 'EPSG:3857')
})
