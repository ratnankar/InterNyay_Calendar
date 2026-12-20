import React, { useDeferredValue, ComponentRef, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Keyboard, LayoutChangeEvent, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { Gesture, GestureDetector } from 'react-native-gesture-handler'
import Reanimated, { cancelAnimation, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { Text } from '../ui'
import { useLatest, useOnChange } from '../hooks'
import { longDate, MONTHS, parseKey } from '../dates'
import { noCourtSelected } from '../hearings'
import { compare, compareNames, leavesOn, matchesLeave, sameCourt } from '../leave'
import { useReduceMotion } from '../motion'
import { font, liftShadow, makeStyles, radius, theme } from '../theme'
import { HearingEntry, JudgeLeave } from '../types'
import Icon from './Icon'
import LeaveByDay from './LeaveByDay'
import { CourtChips, LeaveRows, LeaveSearch } from './LeaveParts'
import Tappable from './Tappable'

export const HANDLE_HEIGHT = 48

const MIN_PANEL = 240
const MAX_PANEL = 560

const singleCourt = (selected: string[]) => {
  const courts = noCourtSelected(selected) ? [] : selected.filter(Boolean)
  return courts.length === 1 ? courts : []
}

// The panel comes to rest without bouncing past its end
const SETTLE = { duration: 560, dampingRatio: 1, overshootClamping: true }

const panelHeightOf = (zone: number) => Math.max(MIN_PANEL, Math.min(MAX_PANEL, Math.round(zone * 0.8)))

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  date: string
  scope?: 'month' | 'day'
  bottomInset?: number
  leaves: JudgeLeave[]
  entries: HearingEntry[]
  courts: string[]
  // The court the account prefers (first of the court preferences); opens the panel on it when no court is selected
  defaultCourt?: string
  selectedCourt: string[]
  colourOf: (court: string) => string
}

function LeaveSlider({ open, onOpenChange, date: dateProp, scope = 'month', bottomInset = 0, leaves, entries: entriesProp, courts, defaultCourt, selectedCourt, colourOf }: Props) {
  const s = useS()
  // The month panel keeps its own date: picking a day or month here must not move the main hearing calendar.
  // It follows the calendar when the calendar itself moves.
  const [viewDate, setViewDate] = useState(dateProp)
  useOnChange(dateProp, setViewDate)
  const date = scope === 'day' ? dateProp : viewDate
  const monthId = date.slice(0, 7)
  const entries = useMemo(
    () => (scope === 'day' ? entriesProp : entriesProp.filter(e => e.date.startsWith(monthId))),
    [entriesProp, scope, monthId],
  )
  const reduce = useReduceMotion()
  const [zoneHeight, setZoneHeight] = useState(0)
  const preferred = defaultCourt && courts.includes(defaultCourt) ? [defaultCourt] : []
  const chosen = (selected: string[]) => {
    const one = singleCourt(selected)
    // No court picked on the calendar: start on the preferred court ("All" is still one tap away)
    return one.length || selected.length ? one : preferred
  }
  const [chips, setChips] = useState<string[]>(() => (open ? chosen(selectedCourt) : []))
  // Day view search: judge name, court, district or reason
  const [query, setQuery] = useState('')
  const needle = query.trim().toLowerCase()
  // The day list is only built once the panel has been opened, so app start and reload stay light
  const [everOpened, setEverOpened] = useState(open)
  if (open && !everOpened) setEverOpened(true)
  // And never in the same render that starts the panel moving
  const listReady = useDeferredValue(everOpened)
  if (!open && query) setQuery('')

  const panelHeight = panelHeightOf(zoneHeight)

  // On a phone the keyboard slides over the bottom of the screen, and this panel is anchored to the bottom,
  // so the search box ended up underneath it. While the keyboard is up, lift the panel above it and shrink it to fit.
  const zoneRef = useRef<ComponentRef<typeof View>>(null)
  const [lift, setLift] = useState(0)
  useEffect(() => {
    const ios = Platform.OS === 'ios'
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', e => {
      zoneRef.current?.measureInWindow((_x, y, _w, h) => setLift(Math.max(0, Math.round(y + h - e.endCoordinates.screenY))))
    })
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setLift(0))
    return () => { show.remove(); hide.remove() }
  }, [])
  const shownHeight = lift > 0 ? Math.max(200, Math.min(panelHeight, zoneHeight - lift - 8)) : panelHeight
  const handleHeight = HANDLE_HEIGHT + bottomInset
  const closedY = panelHeight - handleHeight
  const y = useSharedValue(closedY)
  const getLimit = useLatest(closedY)
  const getOpen = useLatest(open)

  // The panel carries on at the speed the finger let go with, then comes to rest without bouncing past its end
  const settle = useCallback((target: boolean) => {
    const to = target ? 0 : getLimit()
    y.set(reduce ? to : withSpring(to, SETTLE))
  }, [y, reduce, getLimit])

  // The panel is only drawn once it has been put at its real closed position, so it never flashes open on reload
  const placed = zoneHeight > 0
  const onZoneLayout = (e: LayoutChangeEvent) => {
    const height = e.nativeEvent.layout.height
    y.set(getOpen() ? 0 : panelHeightOf(height) - handleHeight)
    setZoneHeight(height)
  }

  useEffect(() => {
    if (zoneHeight <= 0) return
    y.set(getOpen() ? 0 : closedY)
  }, [closedY, zoneHeight, y, getOpen])

  useEffect(() => { if (placed) settle(open) }, [open, settle, placed])

  useOnChange(open ? selectedCourt : null, courts => {
    if (courts) setChips(chosen(courts))
  })

  // Dragging the handle: the panel follows the finger on the UI thread and keeps its speed on release
  const from = useSharedValue(0)
  const pan = Gesture.Pan()
    .activeOffsetY([-6, 6])
    .failOffsetX([-10, 10])
    .onStart(() => { cancelAnimation(y); from.set(y.get()) })
    .onUpdate(e => { y.set(Math.min(closedY, Math.max(0, from.get() + e.translationY))) })
    .onEnd((e, success) => {
      const v = Math.min(closedY, Math.max(0, from.get() + e.translationY))
      const target = !success ? open : e.velocityY < -400 ? true : e.velocityY > 400 ? false : v < closedY / 2
      const to = target ? 0 : closedY
      y.set(reduce ? to : withSpring(to, { ...SETTLE, velocity: e.velocityY }))
      if (target !== open) scheduleOnRN(onOpenChange, target)
    })
  const scrim = useAnimatedStyle(() => ({ opacity: Math.max(0, Math.min(1, 1 - y.get() / Math.max(closedY, 1))) }))
  const slide = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }))

  const daily = scope === 'day'
  const prefix = date.slice(0, 7)
  const label = daily ? longDate(date) : `${MONTHS[parseKey(date).getMonth()]} ${parseKey(date).getFullYear()}`

  // The month list only depends on the month; a day pick inside it must not rebuild the lists below
  const stamp = daily ? date : prefix
  const monthLeaves = useMemo(
    () => (daily
      ? leavesOn(leaves, stamp).sort((a, b) => compareNames(a.court, b.court) || compareNames(a.name, b.name))
      : leaves
        .filter(l => l.leaveFrom <= `${prefix}-31` && (l.leaveTo || l.leaveFrom) >= `${prefix}-01`)
        .sort((a, b) => compare(a.leaveFrom, b.leaveFrom) || compareNames(a.name, b.name))),
    [leaves, prefix, stamp, daily],
  )

  const courtLeaves = useMemo(
    () => (chips.length ? monthLeaves.filter(l => chips.some(c => sameCourt(l.court, c))) : monthLeaves),
    [monthLeaves, chips],
  )

  const archiveLeaves = useMemo(
    () => (chips.length ? leaves.filter(l => chips.some(c => sameCourt(l.court, c))) : leaves),
    [leaves, chips],
  )

  const rows = useMemo(() => {
    if (!daily) return []
    return courtLeaves
      .filter(l => !needle || [l.name, l.court, l.district, l.reason].some(v => (v || '').toLowerCase().includes(needle)))
      .map(l => ({ leave: l, cases: entries.filter(e => matchesLeave(l, e)) }))
      .sort((a, b) => b.cases.length - a.cases.length)
  }, [courtLeaves, entries, daily, needle])

  const pick = setViewDate

  return (
    <View ref={zoneRef} collapsable={false} style={s.zone} pointerEvents="box-none" onLayout={onZoneLayout}>
      {placed ? (
        <>
          <Reanimated.View pointerEvents={open ? 'auto' : 'none'} style={[s.scrim, scrim]}>
            <Pressable style={s.fill} onPress={() => onOpenChange(false)} accessibilityLabel="Close judges on leave" />
          </Reanimated.View>

          <Reanimated.View style={[s.panel, { height: shownHeight, bottom: lift }, slide]}>
            <GestureDetector gesture={pan}>
            <View collapsable={false}>
              <Tappable
                onPress={() => onOpenChange(!open)}
                pressedScale={0.99}
                accessibilityRole="button"
                accessibilityState={{ expanded: open }}
                accessibilityLabel="Judges on leave"
                style={[s.handle, { height: handleHeight, paddingBottom: bottomInset }]}
              >
                <View style={s.grabber} />
                <View style={s.handleRow}>
                  <Icon name="leave" size={18} color={theme.danger} />
                  <Text style={s.title}>Judges on leave</Text>
                  <Icon name={open ? 'chevronDown' : 'chevronUp'} size={22} color={theme.muted} />
                </View>
              </Tappable>
            </View>
            </GestureDetector>

            <CourtChips courts={courts} value={chips} onChange={setChips} colourOf={colourOf} />

            {daily ? (
              <>
                <LeaveSearch value={query} onChange={setQuery} placeholder="Search judge, court or reason" label="Search judges on leave" />
                <ScrollView style={s.list} contentContainerStyle={s.listContent} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
                  <Text style={s.summary}>
                    {needle
                      ? `${rows.length} judge${rows.length === 1 ? '' : 's'} match your search on ${label}`
                      : `${rows.length} judge${rows.length === 1 ? '' : 's'} on leave on ${label}`}
                  </Text>
                  {rows.length === 0 ? (
                    <Text style={s.empty}>
                      {needle ? 'No judges match your search on this day.' : chips.length ? 'No judges on leave for the selected courts on this day.' : 'No judges on leave on this day.'}
                    </Text>
                  ) : null}
                  <LeaveRows items={rows} />
                </ScrollView>
              </>
            ) : !listReady ? null : (
              <LeaveByDay month={date} leaves={courtLeaves} archive={archiveLeaves} entries={entries} filtered={chips.length > 0} onPickDate={pick} />
            )}
          </Reanimated.View>
        </>
      ) : null}
    </View>
  )
}

export default React.memo(LeaveSlider)

const useS = makeStyles(() => StyleSheet.create({
  zone: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden' },
  fill: { flex: 1 },
  scrim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: theme.scrim },
  panel: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: theme.card, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, borderTopWidth: 1, borderColor: theme.line, ...liftShadow },
  handle: { height: HANDLE_HEIGHT, paddingHorizontal: 16, justifyContent: 'center' },
  grabber: { position: 'absolute', top: 6, alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: theme.line },
  handleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  title: { flex: 1, ...font.body, fontWeight: '700', color: theme.danger },
  list: { flex: 1 },
  listContent: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 24, gap: 12 },
  summary: { ...font.small, color: theme.muted },
  empty: { textAlign: 'center', ...font.body, color: theme.muted, marginTop: 24 },
}))
