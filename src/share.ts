import { Linking, Platform, Share } from 'react-native'

// Hands text to the phone's share sheet. In the browser it uses the share dialog when asked and the browser has one,
// otherwise it copies to the clipboard. Errors (also the user closing the sheet) are left to the caller.
export async function shareText(text: string, opts: { webShare?: boolean } = {}): Promise<'shared' | 'copied' | 'none'> {
  if (Platform.OS !== 'web') {
    await Share.share({ message: text })
    return 'shared'
  }
  const nav = (globalThis as any).navigator
  if (opts.webShare && nav?.share) { await nav.share({ text }); return 'shared' }
  if (nav?.clipboard) { await nav.clipboard.writeText(text); return 'copied' }
  return 'none'
}

// Puts text on the clipboard. On the phone it uses expo-clipboard (loaded only when needed so the browser build never touches it).
export async function copyText(text: string): Promise<boolean> {
  try {
    if (Platform.OS === 'web') {
      const nav = (globalThis as any).navigator
      if (!nav?.clipboard) return false
      await nav.clipboard.writeText(text)
      return true
    }
    // Loaded only when needed, so the web build never pulls it in
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Clipboard = require('expo-clipboard') as typeof import('expo-clipboard')
    await Clipboard.setStringAsync(text)
    return true
  } catch {
    return false
  }
}

// A VC link as the user typed it may lack the scheme ("meet.google.com/abc"); the phone cannot open it without one
export function vcUrl(link: string): string {
  const t = link.trim()
  return /^[a-z][a-z0-9+.-]*:\/\//i.test(t) ? t : `https://${t}`
}

export async function openVc(link: string): Promise<boolean> {
  try {
    await Linking.openURL(vcUrl(link))
    return true
  } catch {
    return false
  }
}
