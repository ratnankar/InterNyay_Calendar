import React, { useEffect, useRef } from 'react'
import { Animated, StyleProp, ViewStyle } from 'react-native'
import { useAnimatedValue } from '../hooks'
import { duration, ease, native, slow, useReduceMotion } from '../motion'

interface Props {
  children: React.ReactNode
  variant?: 'rise' | 'pop' | 'fade'
  delay?: number
  skip?: boolean
  style?: StyleProp<ViewStyle>
}

export default function Reveal({ children, variant = 'rise', delay = 0, skip = false, style }: Props) {
  const reduce = useReduceMotion()
  const progress = useAnimatedValue(skip ? 1 : 0)
  const first = useRef({ delay, variant, skip })

  useEffect(() => {
    const { delay: wait, skip: instant } = first.current
    if (reduce || instant) {
      progress.setValue(1)
      return
    }
    const run = Animated.timing(progress, {
      toValue: 1,
      delay: wait,
      duration: first.current.variant === 'pop' ? slow(250) : duration.base,
      easing: ease.standard,
      useNativeDriver: native,
    })
    run.start()
    return () => run.stop()
  }, [reduce, progress])

  const transform =
    variant === 'rise' ? [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }]
    : variant === 'pop' ? [{ scale: progress.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) }]
    : []

  return <Animated.View style={[style, { opacity: progress, transform }]}>{children}</Animated.View>
}
