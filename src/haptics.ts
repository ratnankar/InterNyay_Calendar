import { Platform } from 'react-native'
import * as Haptics from 'expo-haptics'

const run = (play: () => Promise<void>) => {
  if (Platform.OS !== 'web') play().catch(() => undefined)
}

export const tickHaptic = () => run(() => Haptics.selectionAsync())
export const snapHaptic = () => run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light))
