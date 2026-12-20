import { Linking, Platform, Share } from 'react-native'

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

export async function copyText(text: string): Promise<boolean> {
  try {
    if (Platform.OS === 'web') {
      const nav = (globalThis as any).navigator
      if (!nav?.clipboard) return false
      await nav.clipboard.writeText(text)
      return true
    }
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Clipboard = require('expo-clipboard') as typeof import('expo-clipboard')
    await Clipboard.setStringAsync(text)
    return true
  } catch {
    return false
  }
}

function vcUrl(link: string): string {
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
