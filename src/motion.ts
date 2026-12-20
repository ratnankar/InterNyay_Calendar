import { tickHaptic } from './haptics'
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { AccessibilityInfo, Animated, Easing, LayoutAnimation, Platform, useWindowDimensions } from 'react-native'
import { Gesture } from 'react-native-gesture-handler'
import { cancelAnimation, Easing as UIEasing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { useAnimatedValue } from './hooks'

export const native = Platform.OS !== 'web'

export const duration = { fast: 260, base: 480, slow: 760 }

// One set of curves for the whole app, so every surface accelerates and settles the same way
export const ease = {
  // Things that resize or move inside a screen: expanding cards, list reveals, month slides, chevrons
  standard: Easing.bezier(0.2, 0, 0, 1),
  // Surfaces and content leaving: ease-out too, so they react the moment they are asked to
  exit: Easing.bezier(0.23, 1, 0.32, 1),
}

const easeOut = ease.standard

// Kept outside React so plain functions (animateLayout) can honour the phone's reduce-motion setting too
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

// Call just before a state change that adds, removes or moves views, so they glide instead of jumping
export function animateLayout(ms: number = duration.base) {
  if (reduced) return
  LayoutAnimation.configureNext({
    duration: ms,
    create: { type: LayoutAnimation.Types.easeInEaseOut, property: LayoutAnimation.Properties.opacity },
    update: { type: LayoutAnimation.Types.easeInEaseOut },
    delete: { type: LayoutAnimation.Types.easeInEaseOut, property: LayoutAnimation.Properties.opacity },
  })
}

// Entry delay for list rows: the first few cascade in, later ones appear together so long lists stay quick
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


// Small month swiping: the month follows the finger, fades out when released, then the next one slides in.
// The finger and the animation both run on the UI thread.
export function useFadePager(order: number, onStep: (delta: number) => void, distance = 48) {
  const reduce = useReduceMotion()
  const { width } = useWindowDimensions()
  const reach = Math.min(120, width * 0.3)
  const x = useSharedValue(0)
  const fade = useSharedValue(1)
  const swiped = useSharedValue(false)
  const last = useRef(order)

  const gesture = Gesture.Pan()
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
      fade.set(withTiming(0, { duration: 180 }))
      x.set(withTiming(-dir * reach, { duration: 180, easing: UI_OUT }, finished => {
        if (finished) scheduleOnRN(onStep, dir)
      }))
    })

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

// A full-width month slide takes this long, a short finish takes less
const MONTH_SLIDE = 820
const MONTH_MIN = 600
// Starts at the speed of the finger and eases to a stop
const MONTH_EASE = UIEasing.bezier(0.3, 0.7, 0.2, 1)

// Month sliding, like Google Calendar: the previous, current and next month sit side by side and the whole
// strip follows the finger. x is the strip's absolute position (month n sits at (n - base) * width), so a
// swipe ends exactly where the next month's own position is and nothing is reset afterwards.
// `place(n)` is the left edge of month number n (year * 12 + month) inside the strip.
export function useMonthSlider(order: number, width: number, onStep: (delta: number) => void, onUp?: () => void, distance = 48) {
  const reduce = useReduceMotion()
  const [base, setBase] = useState(order)
  // Far from where the strip started (a jump of years): start counting again from here
  if (Math.abs(order - base) > MONTH_SPAN - 3) setBase(order)
  const rest = -(order - base) * width
  const x = useSharedValue(rest)
  // Where the strip belongs, kept on the UI thread so a quick second swipe starts from the right month
  const home = useSharedValue(rest)
  const swiped = useSharedValue(false)
  // Months swiped but not yet reported to React. The state change waits until the slide has stopped, so the
  // re-render and view mounting never land in the middle of the animation
  const pending = useSharedValue(0)
  const lastBase = useRef(base)
  const last = useRef(order)
  const lastWidth = useRef(width)

  const sideways = Gesture.Pan()
    .activeOffsetX([-8, 8])
    .failOffsetY([-12, 12])
    .onStart(() => {
      cancelAnimation(x)
      // A new swipe while the last one is still sliding: let React catch up first
      if (pending.get() !== 0) { const d = pending.get(); pending.set(0); scheduleOnRN(onStep, d) }
    })
    .onUpdate(e => {
      if (!reduce && width > 0) x.set(home.get() + Math.max(-width, Math.min(width, e.translationX)))
    })
    .onEnd((e, success) => {
      const dx = e.translationX
      const commit = success && (Math.abs(dx) >= distance || (Math.abs(e.velocityX) > 350 && Math.abs(dx) > 16))
      if (!commit) {
        x.set(withTiming(home.get(), { duration: duration.fast, easing: UI_OUT }))
        return
      }
      const dir = dx < 0 ? 1 : -1
      scheduleOnRN(tickHaptic)
      if (!reduce && width > 0) {
        home.set(home.get() - dir * width)
        swiped.set(true)
        // Finish from wherever the finger let go; a faster flick finishes faster
        const remaining = Math.max(0, width - Math.abs(dx))
        const fast = Math.min(1, Math.abs(e.velocityX) / 2000)
        const ms = Math.round(Math.max(MONTH_MIN, Math.min(MONTH_SLIDE, (remaining / width) * MONTH_SLIDE + 220 - fast * 60)))
        pending.set(pending.get() + dir)
        x.set(withTiming(home.get(), { duration: ms, easing: MONTH_EASE }, () => {
          const d = pending.get()
          if (d !== 0) { pending.set(0); scheduleOnRN(onStep, d) }
        }))
        return
      }
      scheduleOnRN(onStep, dir)
    })

  const opened = useSharedValue(false)
  const upward = Gesture.Pan()
    .enabled(!!onUp)
    .activeOffsetY(-10)
    .failOffsetX([-14, 14])
    .onBegin(() => { opened.set(false) })
    .onUpdate(e => {
      if (onUp && !opened.get() && e.translationY <= -distance / 2) {
        opened.set(true)
        scheduleOnRN(onUp)
      }
    })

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
  // MONTH_SPAN months of room on each side, so every month, including neighbours sliding in, lies inside the strip
  const place = (n: number) => (n - base + MONTH_SPAN) * width
  return { style, gesture: Gesture.Race(sideways, upward), place }
}
