import { useContext, useRef } from 'react'
import { NativeScrollEvent, NativeSyntheticEvent, ScrollView, ScrollViewProps, StyleSheet, View } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import { useSharedValue } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { SheetDragContext } from './sheetDrag'

interface Props extends ScrollViewProps {
  // A sheet whose body takes its own drags (a drawing pad) turns the drag-down-to-close off for the body
  dragToClose?: boolean
}

// The list's native scrolling and the sheet's drag-down-to-close run side by side; the drag only moves the sheet
// when the list was at its top as the finger landed
export default function SheetScroll({ children, dragToClose = true, onScroll, contentContainerStyle, ...rest }: Props) {
  const insets = useSafeAreaInsets()
  const drag = useContext(SheetDragContext)
  const atTop = useSharedValue(true)
  const list = useRef(Gesture.Native())

  const track = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    atTop.set(e.nativeEvent.contentOffset.y <= 0)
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
  if (!drag || !dragToClose) return <View style={s.fill}>{scroll}</View>

  // eslint-disable-next-line react-hooks/refs
  const native = list.current
  const body = drag.body(() => { 'worklet'; return atTop.get() }).simultaneousWithExternalGesture(native)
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
