import { Alert } from 'react-native'

let last = 0
export function reportError(error: unknown) {
  const now = Date.now()
  if (now - last < 3000) return
  last = now
  const e = error as { message?: string } | string | undefined
  const text = (typeof e === 'string' ? e : e?.message) || 'Unknown error'
  Alert.alert('Something went wrong', text.slice(0, 500))
}

export function installErrorGuard() {
  const utils = (globalThis as any).ErrorUtils
  if (!utils?.setGlobalHandler) return
  const previous = utils.getGlobalHandler?.()
  utils.setGlobalHandler((error: unknown, isFatal?: boolean) => {
    if (__DEV__ && previous) { previous(error, isFatal); return }
    reportError(error)
  })
}
