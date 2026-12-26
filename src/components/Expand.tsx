import React, { useCallback, useEffect, useRef, useState } from 'react'
import { StyleProp, ViewStyle } from 'react-native'
import Reanimated, { cancelAnimation, Easing as UIEasing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { duration, useReduceMotion } from '../motion'

interface Props {
  open: boolean
  children: React.ReactNode
  style?: StyleProp<ViewStyle>
}

interface Change {
  open: boolean
  reduce: boolean
  wasMounted: boolean
  wasFixed: boolean
}

// Height and fade both run on the UI thread (Reanimated), so opening a long card never competes
// with JavaScript work and stays smooth even while the list underneath is busy.
const IN = UIEasing.bezier(0.2, 0, 0, 1)
const OUT = UIEasing.bezier(0.23, 1, 0.32, 1)

export default function Expand({ open, children, style }: Props) {
  const reduce = useReduceMotion()
  const [mounted, setMounted] = useState(open)
  const [fixed, setFixed] = useState(false)
  const [change, setChange] = useState<Change | null>(null)
  const height = useSharedValue(0)
  const fade = useSharedValue(open ? 1 : 0)
  const measured = useRef(0)
  const target = useRef(-1)
  const phase = useRef<'idle' | 'opening' | 'closing'>('idle')
  const token = useRef(0)

  const finish = useCallback((show: boolean, id: number) => {
    if (id !== token.current) return
    phase.current = 'idle'
    setFixed(false)
    if (!show) setMounted(false)
  }, [])

  const animate = useCallback((to: number, show: boolean, ms: number = duration.base) => {
    const id = ++token.current
    target.current = to
    fade.set(withTiming(show ? 1 : 0, { duration: show ? ms : Math.min(ms, duration.fast), easing: show ? IN : OUT }))
    height.set(withTiming(to, { duration: ms, easing: IN }, finished => {
      if (finished) scheduleOnRN(finish, show, id)
    }))
  }, [height, fade, finish])

  if (!change || change.open !== open) {
    setChange({ open, reduce, wasMounted: mounted, wasFixed: fixed })
    if (open) {
      setMounted(true)
      setFixed(!reduce)
    } else if (mounted) {
      setFixed(!reduce)
      if (reduce) setMounted(false)
    }
  }

  useEffect(() => {
    if (!change) return
    if (change.open) {
      if (change.reduce) {
        fade.set(1)
        phase.current = 'idle'
        return
      }
      phase.current = 'opening'
      target.current = -1
      if (!change.wasMounted) {
        cancelAnimation(height)
        height.set(0)
        fade.set(0)
      } else if (measured.current > 0) {
        animate(measured.current, true)
      }
    } else if (change.wasMounted) {
      if (change.reduce) {
        phase.current = 'idle'
        return
      }
      phase.current = 'closing'
      if (!change.wasFixed) height.set(measured.current)
      animate(0, false)
    }
  }, [change, animate, height, fade])

  useEffect(() => () => { token.current++; cancelAnimation(height); cancelAnimation(fade) }, [height, fade])

  const onLayout = (h: number) => {
    measured.current = h
    // Keep the height current while at rest, so a later close starts from the real size.
    if (phase.current === 'idle') height.set(h)
    if (phase.current === 'opening' && h > 0 && Math.abs(h - target.current) > 0.5) animate(h, true, target.current < 0 ? duration.base : duration.fast)
  }

  // Always attached: detaching an animated style leaves its last height on the native view, which
  // stops the box growing when something inside it (Hearing History) opens later.
  const heightStyle = useAnimatedStyle(() => ({ height: fixed ? height.get() : 'auto' }), [fixed])
  const fadeStyle = useAnimatedStyle(() => ({ opacity: fade.get() }))

  if (!mounted) return null
  return (
    <Reanimated.View style={[style, heightStyle, fixed ? { overflow: 'hidden' } : null]}>
      <Reanimated.View
        style={[fadeStyle, fixed ? { position: 'absolute', top: 0, left: 0, right: 0 } : null]}
        onLayout={e => onLayout(e.nativeEvent.layout.height)}
      >
        {children}
      </Reanimated.View>
    </Reanimated.View>
  )
}
