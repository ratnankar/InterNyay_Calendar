import { Pressable, StyleSheet, View } from 'react-native'
import { Text } from '../ui'
import { dateKey, MONTHS, monthOffset, parseKey, sundayColumn, todayKey, weekdayLetters } from '../dates'
import { inCourts } from '../hearings'
import { GestureDetector } from 'react-native-gesture-handler'
import Reanimated from 'react-native-reanimated'
import { useFadePager as useMonthPager } from '../motion'
import { holidayCourtLabel } from '../holidays'
import { HearingEntry, Holiday } from '../types'
import { font, makeStyles, theme } from '../theme'
import HolidayFill from './HolidayFill'
import IconButton from './IconButton'

interface Props {
  base: string
  selected: string
  byDate: Map<string, HearingEntry[]>
  holidayByDate: Map<string, Holiday>
  court: string[]
  onPick: (date: string) => void
  onStep: (delta: number) => void
}

export default function MiniMonth({ base, selected, byDate, holidayByDate, court, onPick, onStep }: Props) {
  const s = useS()
  const d = parseKey(base)
  const year = d.getFullYear()
  const month = d.getMonth()
  const first = monthOffset(year, month)
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const rows = Math.ceil((first + daysInMonth) / 7)
  const today = todayKey()

  const pager = useMonthPager(year * 12 + month, onStep, 40)

  const has = (key: string) => (byDate.get(key) || []).some(e => inCourts(court, e.court))
  const pickedHoliday = holidayByDate.get(selected)

  return (
    <GestureDetector gesture={pager.gesture}>
    <View style={s.wrap} collapsable={false}>
      <View style={s.head}>
        <Text style={s.title}>{MONTHS[month]} {year}</Text>
        <IconButton icon="chevronLeft" label="Previous month" tone="plain" size={32} onPress={() => onStep(-1)} />
        <IconButton icon="chevronRight" label="Next month" tone="plain" size={32} onPress={() => onStep(1)} />
      </View>
      <Reanimated.View style={pager.style}>
        <View style={s.row}>
          {weekdayLetters().map((l, i) => <Text key={i} style={[s.letter, i === sundayColumn() && s.letterSunday]}>{l}</Text>)}
        </View>
        {Array.from({ length: rows }, (_, w) => (
          <View key={w} style={s.row}>
            {Array.from({ length: 7 }, (_, i) => {
              const date = new Date(year, month, 1 - first + w * 7 + i)
              const key = dateKey(date)
              const inMonth = date.getMonth() === month
              const isToday = key === today
              const isSel = key === selected
              const holiday = holidayByDate.get(key)
              return (
                <Pressable key={key} onPress={() => onPick(key)} accessibilityRole="button" accessibilityLabel={`${date.getDate()} ${MONTHS[date.getMonth()]}${holiday ? `, holiday: ${holiday.label}` : ''}`} style={s.cell}>
                  <View style={[s.num, isSel && !isToday && s.numSel, isToday && s.numToday]}>
                    <Text style={[s.numText, !inMonth && s.numOut, date.getDay() === 0 && inMonth && s.numSunday, isSel && !isToday && s.numTextSel, isToday && s.numTextToday]}>{date.getDate()}</Text>
                  </View>
                  <View style={s.dots}>
                    <View style={[s.dot, has(key) && (isToday ? s.dotOnToday : s.dotOn)]} />
                    {holiday ? <View style={s.holidayDot}><HolidayFill holiday={holiday} /></View> : null}
                  </View>
                </Pressable>
              )
            })}
          </View>
        ))}
      </Reanimated.View>
      {pickedHoliday ? (
        <View style={s.holidayNote}>
          <View style={s.holidayMark}><HolidayFill holiday={pickedHoliday} /></View>
          <Text style={s.holidayText} numberOfLines={2}>{pickedHoliday.label} · {holidayCourtLabel(pickedHoliday)}</Text>
        </View>
      ) : null}
    </View>
    </GestureDetector>
  )
}

const useS = makeStyles(() => StyleSheet.create({
  wrap: { paddingHorizontal: 12, paddingBottom: 8 },
  head: { flexDirection: 'row', alignItems: 'center', height: 40, paddingLeft: 8, paddingRight: 0 },
  title: { flex: 1, ...font.label, fontWeight: '500', color: theme.ink },
  row: { flexDirection: 'row' },
  letter: { width: `${100 / 7}%`, textAlign: 'center', ...font.weekday, fontWeight: '500', color: theme.muted },
  cell: { width: `${100 / 7}%`, height: 34, alignItems: 'center', justifyContent: 'flex-start', paddingTop: 1 },
  num: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  numToday: { backgroundColor: theme.brand },
  numSel: { backgroundColor: theme.blueSoft },
  numText: { ...font.caption, fontVariant: font.digits, fontWeight: '400', color: theme.ink },
  numOut: { color: theme.faint },
  numSunday: { color: theme.sunday },
  letterSunday: { color: theme.sunday },
  numTextToday: { color: theme.onBrandFill, fontWeight: '500' },
  numTextSel: { color: theme.brand, fontWeight: '500' },
  dots: { flexDirection: 'row', alignItems: 'center', gap: 3, height: 5 },
  dot: { width: 4, height: 4, borderRadius: 2, marginTop: 0 },
  holidayDot: { width: 5, height: 5, borderRadius: 2.5, overflow: 'hidden' },
  holidayNote: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6, paddingHorizontal: 8 },
  holidayMark: { width: 10, height: 10, borderRadius: 5, overflow: 'hidden' },
  holidayText: { flex: 1, ...font.caption, fontWeight: '500', color: theme.ink },
  dotOn: { backgroundColor: theme.muted },
  dotOnToday: { backgroundColor: theme.brand },
}))
