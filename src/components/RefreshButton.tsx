import { useEffect, useRef, useState } from 'react'
import { Alert, Animated, Easing } from 'react-native'
import { useAnimatedValue } from '../hooks'
import { native, useReduceMotion } from '../motion'
import { errorMessage } from '../api'
import { useRefresh } from '../RefreshContext'
import { theme } from '../theme'
import Icon from './Icon'
import Tappable from './Tappable'

interface Props { label?: string; size?: number; caseId?: number; misc?: boolean }

export default function RefreshButton({ label = 'Refresh', size = 36, caseId, misc = false }: Props) {
  const ctx = useRefresh()
  const reduce = useReduceMotion()
  const spin = useAnimatedValue(0)
  const [caseBusy, setCaseBusy] = useState(false)
  const mounted = useRef(true)
  const scoped = caseId !== undefined
  const busy = scoped ? caseBusy : !!ctx?.refreshing

  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  const press = async () => {
    if (busy || !ctx) return
    if (caseId === undefined) { ctx.refresh(); return }
    setCaseBusy(true)
    try {
      await ctx.refreshCase(caseId, misc)
    } catch (e) {
      Alert.alert('Could not refresh the hearing history', errorMessage(e, 'Try again in a moment'))
    } finally {
      if (mounted.current) setCaseBusy(false)
    }
  }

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
      onPress={press}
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
