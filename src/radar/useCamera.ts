import { useMemo, useState } from 'react'
import { Gesture } from 'react-native-gesture-handler'
import {
  cancelAnimation,
  Easing,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { glide, needsWindow, pan, project, world, type Camera, type Size } from './map'

// Only the visible transform moves at frame rate. The tile grid follows in
// discrete steps and point forecasts follow once the gesture has settled.
export function useCamera(home: Camera, size: Size) {
  const view = useSharedValue(home)
  const anchor = useSharedValue(home)
  const pinched = useSharedValue(false)
  const [camera, setCamera] = useState(home)
  const [point, setPoint] = useState(home)
  const motion = useAnimatedStyle(() => ({ transform: project(home, view.value) }))
  useAnimatedReaction(
    () => view.value,
    (current) => {
      if (!needsWindow(current, anchor.value)) return
      const next = { ...current, zoom: Math.round(current.zoom) }
      anchor.value = next
      scheduleOnRN(setCamera, next)
    },
  )

  const gesture = useMemo(() => {
    const drag = Gesture.Pan()
      .minDistance(2)
      .averageTouches(true)
      .onBegin(() => {
        cancelAnimation(view)
        pinched.value = false
      })
      .onChange(({ changeX, changeY }) => {
        view.value = pan(view.value, changeX, changeY)
      })
      .onFinalize(({ velocityX, velocityY }, success) => {
        const current = view.value
        const coast = success && !pinched.value ? glide(velocityX, velocityY) : null
        const target = coast ? pan(current, coast.dx, coast.dy) : current
        const next = { ...target, zoom: Math.round(target.zoom) }
        if (!coast && current.zoom === next.zoom) {
          scheduleOnRN(setPoint, current)
          return
        }
        view.value = withTiming(
          next,
          { duration: coast?.duration ?? 150, easing: Easing.out(Easing.cubic) },
          (done) => {
            if (done) scheduleOnRN(setPoint, next)
          },
        )
      })
    const pinch = Gesture.Pinch()
      .onStart(() => {
        pinched.value = true
      })
      .onChange(({ scaleChange, focalX, focalY }) => {
        if (!Number.isFinite(scaleChange) || scaleChange <= 0) return
        const current = view.value
        const next = pan(current, 0, 0, scaleChange)
        const ratio = world(next.zoom) / world(current.zoom)
        view.value = pan(
          next,
          (focalX - size.width / 2) * (1 - ratio),
          (focalY - size.height / 2) * (1 - ratio),
        )
      })
    return Gesture.Simultaneous(drag, pinch)
  }, [view, pinched, size.width, size.height])

  function changeZoom(factor?: number) {
    cancelAnimation(view)
    const current = view.value
    const snapped = Math.round(current.zoom)
    const next = factor ? pan({ ...current, zoom: snapped }, 0, 0, factor) : { ...home, zoom: snapped }
    // Never request imagery along a long trip back to a saved place.
    view.value = factor ? withTiming(next, { duration: 180 }) : next
    setPoint(next)
  }

  return { camera, point, motion, gesture, changeZoom }
}
