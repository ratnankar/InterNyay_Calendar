import { useEffect } from 'react'
import { Animated, Easing } from 'react-native'
import { useAnimatedValue } from '../hooks'
import { native, useReduceMotion } from '../motion'
import { useRefresh } from '../RefreshContext'
import { theme } from '../theme'
import Icon from './Icon'
import Tappable from './Tappable'

// The refresh symbol: turns while the hearings reload. Renders nothing outside the home screen
export default function RefreshButton({ label = 'Refresh', size = 36 }: { label?: string; size?: number }) {
  const ctx = useRefresh()
  const reduce = useReduceMotion()
  const spin = useAnimatedValue(0)
  const busy = !!ctx?.refreshing

  useEffect(() => {
    if (!busy || reduce) { spin.setValue(0); return }
    spin.setValue(0)
    const run = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 900, easing: Easing.linear, useNativeDriver: native }))
    run.start()
    return () => run.stop()
  }, [busy, reduce, spin])

  if (!ctx) return null
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] })
  return (
    <Tappable
      onPress={() => { if (!busy) ctx.refresh() }}
      hitSlop={6}
      pressedScale={0.9}
      accessibilityRole="button"
      accessibilityLabel={busy ? 'Refreshing' : label}
      style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center' }}
    >
      <Animated.View style={{ transform: [{ rotate }] }}>
        <Icon name="refresh" size={Math.round(size * 0.6)} color={theme.muted} />
      </Animated.View>
    </Tappable>
  )
}
