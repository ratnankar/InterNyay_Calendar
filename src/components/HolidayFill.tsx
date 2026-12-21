import { StyleSheet, View } from 'react-native'
import Svg, { Polygon } from 'react-native-svg'
import { holidayCourtOf } from '../holidays'
import { Holiday } from '../types'
import { HOLIDAY_COLOURS } from '../theme'

export default function HolidayFill({ holiday, soft }: { holiday: Holiday; soft?: boolean }) {
  const pick = (c: 'DISTRICT' | 'HIGH') => (soft ? HOLIDAY_COLOURS[c].soft : HOLIDAY_COLOURS[c].solid)
  const c = holidayCourtOf(holiday)
  if (c === 'BOTH') {
    // Soft cards get a clean diagonal split (green top-left, red bottom-right); the tiny solid
    // dots in the mini calendar keep the plain left / right halves.
    if (soft) {
      return (
        <View style={s.fill} pointerEvents="none">
          <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
            <Polygon points="0,0 100,0 0,100" fill={HOLIDAY_COLOURS.DISTRICT.soft} />
            <Polygon points="100,0 100,100 0,100" fill={HOLIDAY_COLOURS.HIGH.soft} />
          </Svg>
        </View>
      )
    }
    return (
      <View style={s.fill} pointerEvents="none">
        <View style={[s.half, { backgroundColor: pick('DISTRICT') }]} />
        <View style={[s.half, { backgroundColor: pick('HIGH') }]} />
      </View>
    )
  }
  return <View style={[s.fill, { backgroundColor: pick(c) }]} pointerEvents="none" />
}

const s = StyleSheet.create({
  fill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, flexDirection: 'row' },
  half: { flex: 1 },
})
