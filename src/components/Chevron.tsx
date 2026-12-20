import { useEffect } from 'react'
import { Animated } from 'react-native'
import { useAnimatedValue } from '../hooks'
import { duration, ease, native, useReduceMotion } from '../motion'
import { theme } from '../theme'
import Icon, { IconName } from './Icon'

interface Props {
  open: boolean
  name?: IconName
  openDeg?: number
  size?: number
  color?: string
}

export default function Chevron({ open, name = 'chevronDown', openDeg = 180, size = 16, color }: Props) {
  const reduce = useReduceMotion()
  const turn = useAnimatedValue(open ? 1 : 0)

  useEffect(() => {
    if (reduce) { turn.setValue(open ? 1 : 0); return }
    const run = Animated.timing(turn, { toValue: open ? 1 : 0, duration: duration.base, easing: ease.standard, useNativeDriver: native })
    run.start()
    return () => run.stop()
  }, [open, reduce, turn])

  const rotate = turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${openDeg}deg`] })
  return (
    <Animated.View style={{ transform: [{ rotate }] }}>
      <Icon name={name} size={size} color={color ?? theme.brand} />
    </Animated.View>
  )
}
