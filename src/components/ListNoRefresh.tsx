import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Alert, Animated, Easing, Image, Modal, Pressable, StyleSheet, View } from 'react-native'
import { useAuth } from '../AuthContext'
import { answerCaptcha, cancelCaptcha, CaptchaChallenge, CauseListResult, isChallenge, newCaptcha, refreshCauseList } from '../api'
import { useAnimatedValue } from '../hooks'
import { setListNo } from '../listNo'
import { native, useReduceMotion } from '../motion'
import { Text, TextInput } from '../ui'
import { cardShadow, font, makeStyles, radius, theme } from '../theme'
import Icon from './Icon'
import Tappable from './Tappable'

interface Props { caseId: number; date: string; hasNumber: boolean }

const GOOD = new Set(['UPDATED', 'UNCHANGED'])

export default function ListNoRefresh({ caseId, date, hasNumber }: Props) {
  const s = useS()
  const { session } = useAuth()
  const token = session?.token || ''
  const reduce = useReduceMotion()
  const spin = useAnimatedValue(0)
  const [busy, setBusy] = useState(false)
  const [challenge, setChallenge] = useState<CaptchaChallenge | null>(null)
  const [text, setText] = useState('')
  const [problem, setProblem] = useState('')
  const [sending, setSending] = useState(false)
  const alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])

  useEffect(() => {
    if (!busy || reduce) { spin.setValue(0); return }
    const run = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 900, easing: Easing.linear, useNativeDriver: native }))
    run.start()
    return () => run.stop()
  }, [busy, reduce, spin])

  const finish = (r: CauseListResult) => {
    if (r.causeListNo != null) setListNo(caseId, date, r.causeListNo)
    if (GOOD.has(r.status) && r.causeListNo != null) return
    Alert.alert(r.status === 'UPDATED' ? 'Updated' : 'Cause list', r.message || 'Cause list checked')
  }

  const handle = (res: CauseListResult | CaptchaChallenge) => {
    if (isChallenge(res)) { setChallenge(res); setText(''); setProblem(res.message || ''); return }
    setChallenge(null)
    finish(res)
  }

  const run = async () => {
    if (busy || !token) return
    setBusy(true)
    try {
      handle(await refreshCauseList(token, caseId, date))
    } catch (e) {
      Alert.alert('Could not refresh the cause list', e instanceof Error ? e.message : 'Try again in a moment')
    } finally {
      if (alive.current) setBusy(false)
    }
  }

  const submit = async () => {
    if (!challenge || sending) return
    if (!text.trim()) { setProblem('Type the CAPTCHA shown in the picture'); return }
    setSending(true)
    setProblem('')
    try {
      const res = await answerCaptcha(token, challenge.challengeId, text.trim())
      if (isChallenge(res)) { setChallenge(res); setText(''); setProblem(res.message || 'The CAPTCHA was wrong, type the new one') }
      else { setChallenge(null); finish(res) }
    } catch (e) {
      setChallenge(null)
      Alert.alert('Could not refresh the cause list', e instanceof Error ? e.message : 'Try again in a moment')
    } finally {
      if (alive.current) setSending(false)
    }
  }

  const another = async () => {
    if (!challenge || sending) return
    setSending(true)
    try { setChallenge(await newCaptcha(token, challenge.challengeId)); setText(''); setProblem('') }
    catch (e) { setProblem(e instanceof Error ? e.message : 'Could not get a new CAPTCHA') }
    finally { if (alive.current) setSending(false) }
  }

  const close = () => {
    if (challenge) cancelCaptcha(token, challenge.challengeId)
    setChallenge(null)
  }

  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] })
  const label = busy ? 'Checking the cause list' : hasNumber ? 'Refresh cause list number' : 'Get cause list number'

  return (
    <>
      <Tappable
        onPress={run}
        disabled={busy}
        hitSlop={6}
        pressedScale={0.92}
        accessibilityRole="button"
        accessibilityLabel={label}
        style={hasNumber ? s.round : s.labelled}
      >
        <Animated.View style={{ transform: [{ rotate }] }}>
          <Icon name="refresh" size={hasNumber ? 16 : 15} color={hasNumber ? theme.muted : theme.brand} />
        </Animated.View>
        {hasNumber ? null : <Text style={s.labelText} numberOfLines={1}>{busy ? 'Checking…' : 'Get List No.'}</Text>}
      </Tappable>

      <Modal visible={!!challenge} transparent animationType="fade" onRequestClose={close} statusBarTranslucent>
        <View style={s.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="Dismiss" />
          <View style={s.card} accessibilityViewIsModal>
            <Text style={s.title}>Type the CAPTCHA</Text>
            <Text style={s.sub}>eCourts needs it to read this case&apos;s cause list.</Text>
            {challenge ? <Image source={{ uri: challenge.captchaImage }} style={s.picture} resizeMode="contain" accessibilityLabel="CAPTCHA picture" /> : null}
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder="Type what you see"
              placeholderTextColor={theme.faint}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="off"
              returnKeyType="done"
              onSubmitEditing={submit}
              editable={!sending}
              style={s.input}
              accessibilityLabel="CAPTCHA text"
            />
            {problem ? <Text style={s.problem}>{problem}</Text> : null}
            <View style={s.actions}>
              <Tappable onPress={another} disabled={sending} containerStyle={s.slot} style={[s.btn, s.ghost]} accessibilityRole="button" accessibilityLabel="New picture">
                <Icon name="refresh" size={18} color={theme.ink} />
              </Tappable>
              <Tappable onPress={close} disabled={sending} containerStyle={s.slot} style={[s.btn, s.ghost]} accessibilityRole="button">
                <Text style={s.ghostText}>Cancel</Text>
              </Tappable>
              <Tappable onPress={submit} disabled={sending} containerStyle={s.slotWide} style={[s.btn, s.primary]} accessibilityRole="button">
                {sending ? <ActivityIndicator color={theme.onBrand} /> : <Text style={s.primaryText}>Submit</Text>}
              </Tappable>
            </View>
          </View>
        </View>
      </Modal>
    </>
  )
}

const useS = makeStyles(() => StyleSheet.create({
  round: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  labelled: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 0, borderRadius: radius.pill, paddingHorizontal: 9, paddingVertical: 3, borderWidth: 1, borderColor: theme.brand },
  labelText: { ...font.caption, fontWeight: '700', color: theme.brand },
  backdrop: { flex: 1, backgroundColor: theme.scrim, alignItems: 'center', justifyContent: 'center', padding: 24 },
  card: { width: '100%', maxWidth: 360, backgroundColor: theme.card, borderRadius: radius.lg, padding: 20, borderWidth: 1, borderColor: theme.line, ...cardShadow },
  title: { ...font.title, fontWeight: '700', color: theme.ink },
  sub: { ...font.small, color: theme.muted, marginTop: 2, marginBottom: 12 },
  picture: { width: '100%', height: 80, borderRadius: 8, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: theme.line },
  input: { marginTop: 12, height: 46, borderRadius: 10, borderWidth: 1, borderColor: theme.line, paddingHorizontal: 12, ...font.entry, color: theme.ink },
  problem: { ...font.small, color: theme.danger, marginTop: 8 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 16 },
  slot: { flexShrink: 0 },
  slotWide: { flex: 1 },
  btn: { height: 44, borderRadius: 10, paddingHorizontal: 14, alignItems: 'center', justifyContent: 'center' },
  ghost: { borderWidth: 1, borderColor: theme.line },
  ghostText: { ...font.label, fontWeight: '600', color: theme.ink },
  primary: { backgroundColor: theme.brand },
  primaryText: { ...font.label, fontWeight: '700', color: theme.onBrand },
}))
