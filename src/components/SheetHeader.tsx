import { useContext } from 'react'
import { StyleSheet, View } from 'react-native'
import { GestureDetector } from 'react-native-gesture-handler'
import { SheetDragContext } from './sheetDrag'
import { Text } from '../ui'
import { font, makeStyles, radius, theme } from '../theme'
import { useLayout } from '../layout'
import IconButton from './IconButton'
import RefreshButton from './RefreshButton'

interface Props {
  title: string
  subtitle?: string
  badge?: string
  onClose: () => void
  onPrev?: () => void
  onNext?: () => void
  refresh?: boolean
}

export default function SheetHeader({ title, subtitle, badge, onClose, onPrev, onNext, refresh }: Props) {
  const s = useS()
  const { dialog } = useLayout()
  const drag = useContext(SheetDragContext)
  const head = (
    <View style={[s.wrap, dialog && s.wrapDialog]}>
      {dialog ? null : <View style={s.grabber} />}
      <View style={s.row}>
        <View style={s.text}>
          <Text style={s.title} numberOfLines={2}>{title}</Text>
          {subtitle || badge ? (
            <View style={s.meta}>
              {subtitle ? <Text style={s.sub}>{subtitle}</Text> : null}
              {badge ? <View style={s.badge}><Text style={s.badgeText}>{badge}</Text></View> : null}
            </View>
          ) : null}
        </View>
        {refresh ? <RefreshButton label="Refresh case list" /> : null}
        {onPrev ? <IconButton icon="chevronLeft" label="Previous day" tone="plain" size={36} onPress={onPrev} /> : null}
        {onNext ? <IconButton icon="chevronRight" label="Next day" tone="plain" size={36} onPress={onNext} /> : null}
        <IconButton icon="close" label="Close" tone="plain" onPress={onClose} />
      </View>
    </View>
  )
  return drag ? <GestureDetector gesture={drag.header()}>{head}</GestureDetector> : head
}

const useS = makeStyles(() => StyleSheet.create({
  wrap: { backgroundColor: theme.card, borderBottomWidth: 1, borderBottomColor: theme.line, paddingBottom: 14 },
  wrapDialog: { paddingTop: 16 },
  grabber: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: theme.line, marginTop: 8, marginBottom: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 4, width: '100%', maxWidth: 720, alignSelf: 'center', paddingHorizontal: 16 },
  text: { flex: 1, marginRight: 8 },
  title: { ...font.sheetTitle, fontWeight: '700', color: theme.ink, fontFamily: theme.display },
  meta: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginTop: 3 },
  sub: { ...font.small, color: theme.muted },
  badge: { backgroundColor: theme.blueSoft, borderRadius: radius.pill, paddingHorizontal: 9, paddingVertical: 2 },
  badgeText: { ...font.caption, fontWeight: '700', color: theme.brand },
}))
