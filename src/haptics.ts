import { Platform } from 'react-native'
import * as Haptics from 'expo-haptics'

// One tap per thing that happened (a step, a commit), never per frame, and always beside a visible change
const run = (play: () => Promise<void>) => {
  if (Platform.OS !== 'web') play().catch(() => undefined)
}

export const tickHaptic = () => run(() => Haptics.selectionAsync())
export const snapHaptic = () => run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light))
