import { useContext, useMemo, useRef, useState } from 'react'
import { NativeScrollEvent, NativeSyntheticEvent, ScrollView, ScrollViewProps, StyleSheet, View } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import { useSharedValue } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { SheetDragContext } from './sheetDrag'

interface Props extends ScrollViewProps {
  dragToClose?: boolean
}

export default function SheetScroll({ children, dragToClose = true, onScroll, contentContainerStyle, ...rest }: Props) {
  const insets = useSafeAreaInsets()
  const drag = useContext(SheetDragContext)
  const atTop = useSharedValue(true)
  const [native] = useState(() => Gesture.Native())
  const lastTop = useRef(true)

  const track = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const top = e.nativeEvent.contentOffset.y <= 0
    if (top !== lastTop.current) { lastTop.current = top; atTop.set(top) }
    onScroll?.(e)
  }

  const scroll = (
    <ScrollView
      {...rest}
      onScroll={track}
      scrollEventThrottle={16}
      bounces={!drag || !dragToClose}
      overScrollMode={drag && dragToClose ? 'never' : 'auto'}
      contentContainerStyle={[s.content, contentContainerStyle, { paddingBottom: 40 + insets.bottom }]}
    >
      {children}
    </ScrollView>
  )
  const body = useMemo(
    () => (drag && dragToClose ? drag.body(() => { 'worklet'; return atTop.get() }).simultaneousWithExternalGesture(native) : null),
    [drag, dragToClose, atTop, native],
  )
  if (!body) return <View style={s.fill}>{scroll}</View>

  return (
    <GestureDetector gesture={body}>
      <View style={s.fill} collapsable={false}>
        <GestureDetector gesture={native}>{scroll}</GestureDetector>
      </View>
    </GestureDetector>
  )
}

const s = StyleSheet.create({
  fill: { flex: 1 },
  content: { padding: 16, width: '100%', maxWidth: 720, alignSelf: 'center' },
})
