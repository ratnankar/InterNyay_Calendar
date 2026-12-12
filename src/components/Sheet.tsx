import { snapHaptic } from '../haptics'
import React, { useEffect, useState } from 'react'
import { Modal, Platform, Pressable, StyleSheet, View } from 'react-native'
import { Gesture, GestureHandlerRootView } from 'react-native-gesture-handler'
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context'
import { useLatest, useOnChange } from '../hooks'
import { useLayout } from '../layout'
import { duration, useReduceMotion } from '../motion'
import Reveal from './Reveal'
import { SheetDrag, SheetDragContext } from './sheetDrag'
import { liftShadow, theme, makeStyles } from '../theme'

interface Props {
  visible: boolean
  onClose: () => void
  children: React.ReactNode
  background?: string
}

// How far (or how fast) a downward drag must go to close the sheet
const CLOSE_DISTANCE = 110
const CLOSE_VELOCITY = 500

export default function Sheet({ visible, onClose, children, background }: Props) {
  const s = useS()
  const { dialog, height } = useLayout()
  const reduce = useReduceMotion()
  const y = useSharedValue(0)
  // Where the sheet was when the finger caught it, so grabbing it mid-animation does not make it jump
  const from = useSharedValue(0)
  const allowed = useSharedValue(true)
  // After a drag-close the sheet is already off screen, so the Modal must not slide it out a second time
  const [dragClosed, setDragClosed] = useState(false)
  const getClose = useLatest(onClose)
  const getVisible = useLatest(visible)

  // iPhone's page sheet already closes by dragging down (the system does it); everywhere else this does
  const enabled = dialog || Platform.OS !== 'ios'

  useOnChange(visible, shown => { if (shown) setDragClosed(false) })
  useEffect(() => {
    if (visible) y.set(0)
  }, [visible, y])

  const closed = () => {
    getClose()()
    // A sheet may refuse to close (unsaved changes ask first); then it comes back instead of staying off screen
    setTimeout(() => { if (getVisible()) { setDragClosed(false); y.set(withTiming(0, { duration: reduce ? 0 : duration.base })) } }, 400)
  }
  const commit = () => { setDragClosed(true); snapHaptic() }

  // Runs on the UI thread, so the sheet stays under the finger while the screen behind is busy
  const pan = (fromTop?: () => boolean) => Gesture.Pan()
    .enabled(enabled)
    .activeOffsetY(fromTop ? 12 : 8)
    .failOffsetY(-8)
    .failOffsetX([-24, 24])
    .onBegin(() => { allowed.set(fromTop ? fromTop() : true) })
    .onStart(() => {
      if (!allowed.get()) return
      cancelAnimation(y)
      from.set(y.get())
      scheduleOnRN(setDragClosed, false)
    })
    .onUpdate(e => { if (allowed.get()) y.set(Math.max(0, from.get() + e.translationY)) })
    .onEnd((e, success) => {
      if (!allowed.get()) return
      const dy = from.get() + e.translationY
      const close = success && (dy > CLOSE_DISTANCE || (e.velocityY > CLOSE_VELOCITY && dy > 20))
      const spring = { duration: 300, dampingRatio: 1, velocity: e.velocityY, overshootClamping: true }
      if (close) scheduleOnRN(commit)
      const settled = (finished?: boolean) => {
        'worklet'
        // Not finished means it was caught again on the way out
        if (finished && close) scheduleOnRN(closed)
      }
      const to = close ? height : 0
      y.set(reduce ? withTiming(to, { duration: 0 }, settled) : withSpring(to, spring, settled))
    })

  const drag: SheetDrag = { header: () => pan(), body: fromTop => pan(fromTop) }

  const lift = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }))
  const dim = useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - y.get() / Math.max(height, 1)) }))
  const overlay = Platform.OS !== 'ios'

  if (dialog) {
    return (
      <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent supportedOrientations={['portrait', 'landscape']}>
        <GestureHandlerRootView style={s.fill}>
        <SafeAreaProvider>
          <SheetDragContext.Provider value={drag}>
            <View style={s.backdrop}>
              <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
              <Animated.View style={[s.lift, lift]}>
                <Reveal variant="pop" style={[s.dialog, { height: Math.min(height - 48, 780), backgroundColor: background || theme.bg }]}>
                  <View style={s.fill} accessibilityViewIsModal>{children}</View>
                </Reveal>
              </Animated.View>
            </View>
          </SheetDragContext.Provider>
        </SafeAreaProvider>
        </GestureHandlerRootView>
      </Modal>
    )
  }

  return (
    <Modal
      visible={visible}
      animationType={dragClosed ? 'none' : 'slide'}
      onRequestClose={onClose}
      presentationStyle="pageSheet"
      transparent={overlay}
      statusBarTranslucent
      navigationBarTranslucent
      supportedOrientations={['portrait', 'landscape']}
    >
      <GestureHandlerRootView style={s.fill}>
      <SafeAreaProvider>
        <SheetDragContext.Provider value={drag}>
          {overlay ? <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, s.dim, dim]} /> : null}
          <Animated.View style={[s.fill, lift]}>
            <SafeAreaView style={[s.root, background ? { backgroundColor: background } : null]} edges={['top', 'left', 'right']}>{children}</SafeAreaView>
          </Animated.View>
        </SheetDragContext.Provider>
      </SafeAreaProvider>
      </GestureHandlerRootView>
    </Modal>
  )
}

const useS = makeStyles(() => StyleSheet.create({
  fill: { flex: 1 },
  root: { flex: 1, backgroundColor: theme.bg },
  lift: { width: '100%', alignItems: 'center' },
  dim: { backgroundColor: theme.scrim },
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: theme.scrim },
  dialog: { width: '100%', maxWidth: 640, borderRadius: 24, overflow: 'hidden', ...liftShadow },
}))
