import { useEffect, useState } from 'react'
import { AppState } from 'react-native'
import { capabilitiesUrl, scanTimes, usableLocal, type Region, type Site, type Layer } from './map'

// Request new scan metadata on return to the foreground and every three
// minutes. Keep the last successful set if an automatic refresh fails.
export function useScans(region: Region | undefined, site: Site | undefined, revision: number) {
  const [active, setActive] = useState(AppState.currentState !== 'background')
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => setActive(state === 'active'))
    return () => sub.remove()
  }, [])

  // Keep regional metadata warm so a missing, stale or failed site can
  // return to filtered imagery with the correct timestamps immediately.
  const regional = useTimeline(region, revision, active)
  const local = useTimeline(site, revision, active)
  const available = site && usableLocal(local.frames, Date.now())
  return {
    active,
    layer: available ? site : region,
    ...(available ? local : regional),
    localUnavailable: !!site && !available && (local.failed || local.frames.length > 0),
  }
}

const empty: number[] = []
function useTimeline(layer: Layer | undefined, revision: number, active: boolean) {
  const [data, setData] = useState<{
    layer: Layer
    revision: number
    frames: number[]
    failed: boolean
  }>()

  useEffect(() => {
    if (!layer || !active) return
    let disposed = false
    let controller: AbortController
    const load = async () => {
      controller = new AbortController()
      const timeout = setTimeout(() => controller.abort(), 12000)
      try {
        const response = await fetch(capabilitiesUrl(layer), { signal: controller.signal })
        if (!response.ok) throw new Error('Radar service unavailable')
        const times = scanTimes(await response.text())
        if (!disposed) {
          setData({ layer, revision, frames: times, failed: false })
        }
      } catch {
        if (!disposed)
          setData((previous) => ({
            layer,
            revision,
            failed: true,
            frames:
              previous?.layer === layer && previous.revision === revision ? previous.frames : empty,
          }))
      } finally {
        clearTimeout(timeout)
      }
    }
    void load()
    const timer = setInterval(load, 180000)
    return () => {
      disposed = true
      controller.abort()
      clearInterval(timer)
    }
  }, [layer, active, revision])

  if (!data || data.layer !== layer || data.revision !== revision)
    return { frames: empty, failed: false }
  return { frames: data.frames, failed: data.failed }
}
