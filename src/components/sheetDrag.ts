import { createContext } from 'react'
import type { Gesture } from 'react-native-gesture-handler'

export interface SheetDrag {
  header: () => ReturnType<typeof Gesture.Pan>
  body: (fromTop: () => boolean) => ReturnType<typeof Gesture.Pan>
}

export const SheetDragContext = createContext<SheetDrag | null>(null)
