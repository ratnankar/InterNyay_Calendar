import { tickHaptic } from './haptics'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { AccessibilityInfo, Animated, Easing, LayoutAnimation, Platform, useWindowDimensions } from 'react-native'
import { Gesture } from 'react-native-gesture-handler'
import { cancelAnimation, Easing as UIEasing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { useAnimatedValue } from './hooks'

export const native = Platform.OS !== 'web'

// One knob for the whole app: 1 = original speed, higher = slower.
export const SLOW = 1.6
export const slow = (ms: number) => Math.round(ms * SLOW)

export const duration = { fast: slow(260), base: slow(480), slow: slow(760) }
export const SPRING_MS = slow(560)

export const ease = {
  standard: Easing.bezier(0.2, 0, 0, 1),
  exit: Easing.bezier(0.23, 1, 0.32, 1),
}

const easeOut = ease.standard

let reduced = false
const reduceListeners = new Set<() => void>()
const setReduced = (v: boolean) => {
  if (v === reduced) return
  reduced = v
  reduceListeners.forEach(l => l())
}
AccessibilityInfo.isReduceMotionEnabled().then(setReduced).catch(() => undefined)
AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced)
const subscribeReduced = (l: () => void) => { reduceListeners.add(l); return () => { reduceListeners.delete(l) } }

export function animateLayout(ms: number = duration.base) {
  if (reduced) return
  LayoutAnimation.configureNext({
    duration: ms,
    create: { type: LayoutAnimation.Types.easeInEaseOut, property: LayoutAnimation.Properties.opacity },
    update: { type: LayoutAnimation.Types.easeInEaseOut },
    delete: { type: LayoutAnimation.Types.easeInEaseOut, property: LayoutAnimation.Properties.opacity },
  })
}

export const stagger = (index: number, step = 24, max = 6) => Math.min(index, max) * step

export function useReduceMotion(): boolean {
  return useSyncExternalStore(subscribeReduced, () => reduced, () => false)
}

export function useSlideIn(order: number, fadeFrom = 0.3) {
  const reduce = useReduceMotion()
  const shift = useAnimatedValue(0)
  const fade = useAnimatedValue(1)
  const last = useRef(order)

  useEffect(() => {
    if (last.current === order) return
    const direction = order > last.current ? 1 : -1
    last.current = order
    if (reduce) return
    shift.setValue(direction * 28)
    fade.setValue(fadeFrom)
    Animated.parallel([
      Animated.timing(shift, { toValue: 0, duration: duration.base, easing: easeOut, useNativeDriver: native }),
      Animated.timing(fade, { toValue: 1, duration: duration.base, easing: easeOut, useNativeDriver: native }),
    ]).start()
  }, [order, reduce, fadeFrom, shift, fade])

  return { opacity: fade, transform: [{ translateX: shift }] }
}

const UI_OUT = UIEasing.bezier(0.2, 0, 0, 1)

export function useFadePager(order: number, onStep: (delta: number) => void, distance = 48) {
  const reduce = useReduceMotion()
  const { width } = useWindowDimensions()
  const reach = Math.min(120, width * 0.3)
  const x = useSharedValue(0)
  const fade = useSharedValue(1)
  const swiped = useSharedValue(false)
  const last = useRef(order)

  const gesture = useMemo(() => Gesture.Pan()
    .activeOffsetX([-14, 14])
    .failOffsetY([-14, 14])
    .onUpdate(e => {
      if (reduce) return
      x.set(e.translationX * 0.55)
      fade.set(1 - Math.min(0.45, Math.abs(e.translationX) / 400))
    })
    .onEnd((e, success) => {
      const dx = e.translationX
      const commit = success && (Math.abs(dx) >= distance || (Math.abs(e.velocityX) > 500 && Math.abs(dx) > 20))
      if (!commit) {
        x.set(withTiming(0, { duration: duration.fast, easing: UI_OUT }))
        fade.set(withTiming(1, { duration: duration.fast }))
        return
      }
      const dir = dx < 0 ? 1 : -1
      scheduleOnRN(tickHaptic)
      if (reduce) { scheduleOnRN(onStep, dir); return }
      swiped.set(true)
      fade.set(withTiming(0, { duration: slow(180) }))
      x.set(withTiming(-dir * reach, { duration: slow(180), easing: UI_OUT }, finished => {
        if (finished) scheduleOnRN(onStep, dir)
      }))
    }), [reduce, x, fade, swiped, distance, reach, onStep])

  useEffect(() => {
    if (last.current === order) return
    const direction = order > last.current ? 1 : -1
    last.current = order
    const fromSwipe = swiped.get()
    swiped.set(false)
    if (reduce) { x.set(0); fade.set(1); return }
    x.set(direction * (fromSwipe ? reach : 28))
    fade.set(fromSwipe ? 0 : 0.3)
    x.set(withTiming(0, { duration: duration.base, easing: UI_OUT }))
    fade.set(withTiming(1, { duration: duration.base, easing: UI_OUT }))
  }, [order, reduce, reach, x, fade, swiped])

  const style = useAnimatedStyle(() => ({ opacity: fade.get(), transform: [{ translateX: x.get() }] }))
  return { style, gesture }
}

export const MONTH_SPAN = 1000

const MONTH_SLIDE = 820
const MONTH_EASE = UIEasing.bezier(0.3, 0.7, 0.2, 1)
// Release animation: ease-out quad, so it begins at the finger's speed and then slows to a stop.
const RELEASE_EASE = UIEasing.out(UIEasing.quad)
const RELEASE_MIN_SPEED = 350 // px/s floor, so a very slow release still finishes
const RELEASE_MIN_MS = 220
const RELEASE_MAX_MS = 1200

export function useMonthSlider(order: number, width: number, onStep: (delta: number) => void, onUp?: () => void, distance = 48) {
  const reduce = useReduceMotion()
  const [base, setBase] = useState(order)
  if (Math.abs(order - base) > MONTH_SPAN - 3) setBase(order)
  const rest = -(order - base) * width
  const x = useSharedValue(rest)
  const home = useSharedValue(rest)
  const swiped = useSharedValue(false)
  const pending = useSharedValue(0)
  const grab = useSharedValue(0)
  const lastBase = useRef(base)
  const last = useRef(order)
  const lastWidth = useRef(width)

  const sideways = useMemo(() => Gesture.Pan()
    .activeOffsetX([-8, 8])
    .failOffsetY([-12, 12])
    .onStart(() => {
      cancelAnimation(x)
      grab.set(x.get() - home.get())
      if (pending.get() !== 0) { const d = pending.get(); pending.set(0); scheduleOnRN(onStep, d) }
    })
    .onUpdate(e => {
      if (!reduce && width > 0) x.set(home.get() + Math.max(-width, Math.min(width, grab.get() + e.translationX)))
    })
    .onEnd((e, success) => {
      const dx = e.translationX
      const commit = success && (Math.abs(dx) >= distance || (Math.abs(e.velocityX) > 350 && Math.abs(dx) > 16))
      if (!commit) {
        // Glide back at the speed the finger was moving, not at a fixed fast pace.
        const back = Math.abs(x.get() - home.get())
        const v = Math.max(RELEASE_MIN_SPEED, Math.abs(e.velocityX))
        const ms = Math.max(RELEASE_MIN_MS, Math.min(RELEASE_MAX_MS, Math.round((2 * back / v) * 1000)))
        x.set(withTiming(home.get(), { duration: ms, easing: RELEASE_EASE }))
        return
      }
      const dir = dx < 0 ? 1 : -1
      scheduleOnRN(tickHaptic)
      if (!reduce && width > 0) {
        home.set(home.get() - dir * width)
        swiped.set(true)
        // Carry on at the finger's own release speed. An ease-out quad starts at
        // twice the average speed, so duration = 2 * distance / velocity makes the
        // first frame after release move exactly as fast as the finger was moving.
        const remaining = Math.abs(home.get() - x.get())
        const along = Math.max(0, -dir * e.velocityX)
        const v = Math.max(RELEASE_MIN_SPEED, along)
        const ms = Math.max(RELEASE_MIN_MS, Math.min(RELEASE_MAX_MS, Math.round((2 * remaining / v) * 1000)))
        pending.set(pending.get() + dir)
        x.set(withTiming(home.get(), { duration: ms, easing: RELEASE_EASE }, () => {
          const d = pending.get()
          if (d !== 0) { pending.set(0); scheduleOnRN(onStep, d) }
        }))
        return
      }
      scheduleOnRN(onStep, dir)
    }), [x, home, swiped, pending, grab, reduce, width, distance, onStep])

  const opened = useSharedValue(false)
  const upward = useMemo(() => Gesture.Pan()
    .enabled(!!onUp)
    .activeOffsetY(-10)
    .failOffsetX([-14, 14])
    .onBegin(() => { opened.set(false) })
    .onUpdate(e => {
      if (onUp && !opened.get() && e.translationY <= -distance / 2) {
        opened.set(true)
        scheduleOnRN(onUp)
      }
    }), [onUp, opened, distance])

  useLayoutEffect(() => {
    const restarted = lastBase.current !== base
    const delta = order - last.current
    const resized = lastWidth.current !== width
    lastBase.current = base
    last.current = order
    lastWidth.current = width
    if (!restarted && delta === 0 && !resized) return
    const carried = !restarted && !resized && swiped.get()
    swiped.set(false)
    if (carried) return
    home.set(rest)
    if (restarted || reduce || resized || width <= 0 || Math.abs(delta) !== 1) x.set(rest)
    else x.set(withTiming(rest, { duration: MONTH_SLIDE, easing: MONTH_EASE }))
  }, [order, base, reduce, width, rest, x, home, swiped])

  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }))
  const place = (n: number) => (n - base + MONTH_SPAN) * width
  const gesture = useMemo(() => Gesture.Race(sideways, upward), [sideways, upward])
  return { style, gesture, place }
}
