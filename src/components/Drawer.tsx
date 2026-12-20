import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Modal, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native'
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler'
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated'
import { initialWindowMetrics, SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context'
import { scheduleOnRN } from 'react-native-worklets'
import { snapHaptic } from '../haptics'
import { useLatest, useOnChange } from '../hooks'
import { slow, SPRING_MS, useReduceMotion } from '../motion'
import { liftShadow, theme, makeStyles } from '../theme'

interface Props {
  visible: boolean
  onClose: () => void
  onClosed?: () => void
  children: React.ReactNode
}

const OPEN_MS = slow(450)
const CLOSE_MS = slow(320)
const CURVE = Easing.bezier(0.32, 0.72, 0, 1)
const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1)
const SHADOW_GAP = 16

export default function Drawer({ visible, onClose, onClosed, children }: Props) {
  const s = useS()
  const { width } = useWindowDimensions()
  const panel = Math.min(320, Math.round(width * 0.85))
  const [mounted, setMounted] = useState(visible)
  const [moving, setMoving] = useState(true)
  const t = useSharedValue(0)
  const from = useSharedValue(1)
  const reduce = useReduceMotion()
  const laidOut = useRef(false)
  const getVisible = useLatest(visible)
  const getOnClose = useLatest(onClose)
  const getOnClosed = useLatest(onClosed)

  const done = useCallback((to: number, byUser: boolean) => {
    if (to === 1) { setMoving(false); return }
    laidOut.current = false
    setMounted(false)
    if (byUser) getOnClose()()
    getOnClosed()?.()
  }, [getOnClose, getOnClosed])

  const slideTo = useCallback((to: 0 | 1, byUser = false) => {
    const ms = reduce ? 0 : Math.round((to ? OPEN_MS : CLOSE_MS) * Math.max(0.35, Math.abs(to - t.get())))
    t.set(withTiming(to, { duration: ms, easing: to ? CURVE : EASE_OUT }, finished => {
      if (finished) scheduleOnRN(done, to, byUser)
    }))
  }, [t, reduce, done])

  useOnChange(visible, shown => {
    setMoving(true)
    if (shown) setMounted(true)
  })

  useEffect(() => {
    if (visible) { if (laidOut.current) slideTo(1) }
    else if (mounted) slideTo(0)
  }, [visible, mounted, slideTo])

  const onPanelLayout = useCallback(() => {
    if (laidOut.current) return
    laidOut.current = true
    if (getVisible()) slideTo(1)
  }, [slideTo, getVisible])

  const dismiss = useCallback(() => {
    setMoving(true)
    slideTo(0, true)
  }, [slideTo])

  const pan = useMemo(() => Gesture.Pan()
    .activeOffsetX(-10)
    .failOffsetY([-15, 15])
    .onStart(() => {
      cancelAnimation(t)
      from.set(t.get())
      scheduleOnRN(setMoving, true)
    })
    .onUpdate(e => { t.set(Math.max(0, Math.min(1, from.get() + e.translationX / panel))) })
      // eslint-disable-next-line react-hooks/refs
    .onEnd((e, success) => {
      const close = success && (e.translationX < -panel * 0.3 || e.velocityX < -500)
      const to = close ? 0 : 1
      if (close) scheduleOnRN(snapHaptic)
      const settled = (finished?: boolean) => {
        'worklet'
        if (finished) scheduleOnRN(done, to, close)
      }
      t.set(reduce
        ? withTiming(to, { duration: 0 }, settled)
        : withSpring(to, { duration: SPRING_MS, dampingRatio: 1, velocity: e.velocityX / panel, overshootClamping: true }, settled))
    }), [t, from, panel, reduce, done])

  const scrimStyle = useAnimatedStyle(() => ({ opacity: t.get() }))
  const panelStyle = useAnimatedStyle(() => ({ transform: [{ translateX: (t.get() - 1) * (panel + SHADOW_GAP) }] }))

  return (
    <Modal visible={mounted} transparent animationType="none" onRequestClose={dismiss} statusBarTranslucent>
      <GestureHandlerRootView style={s.fill}>
        <SafeAreaProvider initialMetrics={initialWindowMetrics}>
          <GestureDetector gesture={pan}>
            <View style={s.fill} collapsable={false}>
              <Animated.View style={[s.scrim, scrimStyle]}>
                <Pressable style={s.fill} onPress={dismiss} accessibilityLabel="Close menu" />
              </Animated.View>
              <Animated.View onLayout={onPanelLayout} renderToHardwareTextureAndroid={moving} style={[s.panel, { width: panel }, panelStyle]}>
                <SafeAreaView style={s.fill} edges={['top', 'bottom', 'left']}>{children}</SafeAreaView>
              </Animated.View>
            </View>
          </GestureDetector>
        </SafeAreaProvider>
      </GestureHandlerRootView>
    </Modal>
  )
}

const useS = makeStyles(() => StyleSheet.create({
  fill: { flex: 1 },
  scrim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: theme.scrim },
  panel: { position: 'absolute', top: 0, bottom: 0, left: 0, backgroundColor: theme.card, borderTopRightRadius: 16, borderBottomRightRadius: 16, overflow: 'hidden', ...liftShadow },
}))
