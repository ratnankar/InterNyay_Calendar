import { createContext } from 'react'
import type { Gesture } from 'react-native-gesture-handler'

// Lets the header and the scrolling body of a sheet take part in the "drag down to close" gesture owned by <Sheet>
export interface SheetDrag {
  header: () => ReturnType<typeof Gesture.Pan>
  // fromTop says whether the list was at its very top when the finger landed; only then may the drag move the sheet
  body: (fromTop: () => boolean) => ReturnType<typeof Gesture.Pan>
}

export const SheetDragContext = createContext<SheetDrag | null>(null)
