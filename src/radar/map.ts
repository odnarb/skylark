import type { Place } from '../types'
import { stations } from './stations.ts'

type Coordinates = Pick<Place, 'lat' | 'lon'>
type Point = { x: number; y: number }
export type Camera = Point & { zoom: number }
export type Size = { width: number; height: number }

// Geographic extents published by NOAA OpenGeo for each MRMS mosaic.
const mosaics = {
  alaska: [-176, 50, -126, 72],
  hawaii: [-164, 15, -151, 26],
  guam: [140, 9, 150, 18],
  conus: [-130, 20, -60, 55],
  carib: [-90, 10, -60, 25],
}
export type Region = keyof typeof mosaics
export type Site = `site:${string}`
export type Layer = Region | Site
export const detailZoom = 10

// The beam widens with range. Use a conservative center-distance cutoff for
// single-radar detail and keep the multi-radar product available everywhere.
export function nearbySite(camera: Camera): Site | undefined {
  if (camera.zoom < detailZoom) return
  const { lat, lon } = coordinates(camera)
  const rad = Math.PI / 180
  let best = Math.sin(100 / (2 * 6371)) ** 2
  let site: Site | undefined
  for (const [id, y, x] of stations) {
    const h =
      Math.sin(((lat - y) * rad) / 2) ** 2 +
      Math.cos(lat * rad) * Math.cos(y * rad) * Math.sin(((lon - x) * rad) / 2) ** 2
    if (h <= best) {
      best = h
      site = `site:${id}`
    }
  }
  return site
}

export function usableLocal(times: number[], now: number) {
  const age = now - times[times.length - 1]
  return times.length >= 2 && age >= -60000 && age <= 15 * 60000
}

export function regionAt({ lat, lon }: Coordinates): Region | undefined {
  return (Object.keys(mosaics) as Region[]).find((key) => {
    const [west, south, east, north] = mosaics[key]
    return lat >= south && lat <= north && lon >= west && lon <= east
  })
}

const tileSize = 256
const circumference = 2 * Math.PI * 6378137 // EPSG:3857 metres at the equator
export const minZoom = 5
export const maxZoom = 11
export function world(zoom: number) {
  'worklet'
  return tileSize * 2 ** zoom
}

// Keep a margin of imagery around the screen. Move the loading window before
// its edge reaches the screen, without resetting the live gesture transform.
export const margin = 192
export function needsWindow(view: Camera, window: Camera) {
  'worklet'
  const zoom = Math.round(view.zoom)
  return (
    zoom !== window.zoom ||
    Math.max(Math.abs(view.x - window.x), Math.abs(view.y - window.y)) * world(zoom) >= margin * 0.6
  )
}

export function coordinates({ x, y }: Point): Coordinates {
  'worklet'
  return { lat: (Math.atan(Math.sinh((1 - 2 * y) * Math.PI)) * 180) / Math.PI, lon: x * 360 - 180 }
}

// Project a layer into the coordinate system of its parent. The inverse
// transform on a new loading window cancels the same motion on the UI thread.
export function project(layer: Camera, view: Camera) {
  'worklet'
  return [
    { translateX: (layer.x - view.x) * world(view.zoom) },
    { translateY: (layer.y - view.y) * world(view.zoom) },
    { scale: 2 ** (view.zoom - layer.zoom) },
  ]
}

export function glide(vx: number, vy: number) {
  'worklet'
  const speed = Math.hypot(vx, vy)
  if (!Number.isFinite(speed) || speed < 85) return null
  // Cubic ease-out's initial slope is 3. Match the velocity at lift-off,
  // limiting a fast flick to less than one margin of extra travel.
  const duration = Math.min(330, 135 + speed * 0.12)
  const k = Math.min(155 / speed, duration / 3000)
  return { dx: vx * k, dy: vy * k, duration }
}

// Store a normalized Mercator centre so zooming keeps the location anchored.
export function centerOn({ lat, lon }: Coordinates): Camera {
  const phi = (Math.max(-85, Math.min(85, lat)) * Math.PI) / 180
  return {
    x: (180 + lon) / 360,
    y: (1 - Math.asinh(Math.tan(phi)) / Math.PI) / 2,
    zoom: 8,
  }
}

export function pan(camera: Camera, dx: number, dy: number, scale = 1): Camera {
  'worklet'
  const zoom = Math.max(minZoom, Math.min(maxZoom, camera.zoom + Math.log2(scale)))
  return {
    x: Math.max(0, Math.min(1, camera.x - dx / world(camera.zoom))),
    y: Math.max(0, Math.min(1, camera.y - dy / world(camera.zoom))),
    zoom,
  }
}

export function viewport(camera: Camera, marker: Point, { width, height }: Size) {
  const { zoom, x, y } = camera
  const pixels = world(zoom)
  const left = x * pixels - width / 2
  const top = y * pixels - height / 2
  const tiles = []
  for (let tx = Math.floor(left / tileSize); tx * tileSize < left + width; tx++) {
    for (let ty = Math.floor(top / tileSize); ty * tileSize < top + height; ty++) {
      if (tx < 0 || ty < 0 || tx >= 2 ** zoom || ty >= 2 ** zoom) continue
      tiles.push({
        url: `https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/tile/${zoom}/${ty}/${tx}`,
        left: tx * tileSize - left,
        top: ty * tileSize - top,
        width: tileSize,
        height: tileSize,
      })
    }
  }
  // One transparent WMS image per scan. Its edges coincide with the visible tile crop.
  const west = (left / pixels - 0.5) * circumference
  const north = (0.5 - top / pixels) * circumference
  const bbox = [
    west,
    north - (height / pixels) * circumference,
    west + (width / pixels) * circumference,
    north,
  ]
    .map((value) => value.toFixed(2))
    .join(',')
  return {
    bbox,
    tiles,
    marker: { left: marker.x * pixels - left, top: marker.y * pixels - top },
    region: regionAt(coordinates(camera)),
  }
}

function product(layer: Layer) {
  const local = layer.startsWith('site:')
  const workspace = local ? layer.slice(5).toLowerCase() : layer
  const name = workspace + (local ? '_sr_bref' : '_bref_qcd')
  const base = `https://opengeo.ncep.noaa.gov/geoserver/${workspace}/${name}/ows?service=WMS&version=1.3.0`
  return { name, base }
}

export const capabilitiesUrl = (layer: Layer) => product(layer).base + '&request=GetCapabilities'
export function legendUrl(layer: Layer) {
  const { name, base } = product(layer)
  return base + `&request=GetLegendGraphic&format=image/png&width=500&height=30&layer=${name}`
}

export function scanUrl(layer: Layer, time: number, bbox: string, size: Size, zoom = 8, density = 1) {
  const { name, base } = product(layer)
  // Ask GeoServer to resample the source raster before reprojection. Avoid
  // sharpening or overshooting radar peaks. Limit high-DPI playback memory.
  const close = zoom >= detailZoom
  const ratio = Math.min(
    close ? Math.max(1, density) : 1,
    (close ? 1536 : 1024) / Math.max(size.width, size.height),
    Math.sqrt((close ? 1800000 : 1000000) / (size.width * size.height)),
  )
  const width = Math.round(size.width * ratio)
  const height = Math.round(size.height * ratio)
  // NOAA's indexed PNG keeps the full spatial grid and alpha channel with
  // much smaller downloads for noisy, high-density single-site images.
  const format = layer.startsWith('site:') ? 'image/png8' : 'image/png'
  return (
    base +
    `&request=GetMap&layers=${name}&styles=&format=${format}&transparent=true` +
    (zoom >= 8 ? '&interpolations=bilinear' : '') +
    `&crs=EPSG:3857&bbox=${bbox}&width=${width}&height=${height}&time=${new Date(time).toISOString()}`
  )
}

// NOAA publishes irregular scan times, so select actual frames nearest each
// six-minute mark back to one hour. Never label an interpolated time as a scan.
export function scanTimes(xml: string): number[] {
  const value = /<Dimension\b[^>]*\bname=["']time["'][^>]*>([^<]*)<\/Dimension>/i.exec(xml)?.[1] ?? ''
  const times = value
    .split(',')
    .map((t) => Date.parse(t.trim()))
    .filter(Number.isFinite)
    .sort((a, b) => b - a)
  if (!times.length) throw new Error('No radar scans available')
  const selected = new Set<number>()
  for (let minutes = 0; minutes <= 60; minutes += 6) {
    const target = times[0] - minutes * 60000
    const closest = times.reduce((a, b) => (Math.abs(a - target) < Math.abs(b - target) ? a : b))
    if (Math.abs(closest - target) <= 3 * 60000) selected.add(closest)
  }
  return [...selected].reverse()
}
