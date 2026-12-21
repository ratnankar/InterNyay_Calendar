import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Text } from '../ui'
import { HearingEntry, HearingLeave } from '../types'
import { applicationFields, badgesOf, chequeFields, hearingFields, roomOf } from '../hearings'
import { todayKey } from '../dates'
import { leaveNotice } from '../leave'
import { listNoOf, useListNoVersion } from '../listNo'
import { useNotes } from '../NotesContext'
import { copyText, openVc } from '../share'
import { cardShadow, font, makeStyles, radius, readable, theme, withAlpha } from '../theme'
import Chevron from './Chevron'
import DetailTable from './DetailTable'
import Expand from './Expand'
import HistoryPanel from './HistoryPanel'
import ListNoRefresh from './ListNoRefresh'
import Icon from './Icon'
import Tappable from './Tappable'

type Value = string | number | null | undefined

const LABEL_W = 96
const RESULT_PAD = 10
const RESULT_INSET = RESULT_PAD + 1 // padding + 1px border

const CHEQUE_TITLE = 'Cheque Dishonour Details (Sec 138 NI Act)'

// `inset` is for lines inside the bordered result box: the box's border + padding push the label
// column right, so its label is made that much narrower and the values line up with the
// Judge / Room / Client rows above it.
function Line({ label, value, inset }: { label: string; value: Value; inset?: boolean }) {
  const s = useS()
  if (value === undefined || value === null || value === '') return null
  return (
    <View style={s.line}>
      <Text style={[s.label, inset && s.labelInset]}>{label}</Text>
      <Text style={s.value}>{String(value)}</Text>
    </View>
  )
}

interface Props {
  entry: HearingEntry
  colour: string
  leave?: HearingLeave
  highlighted?: boolean
  hideCourt?: boolean
  onNote?: (e: HearingEntry, startNew?: boolean) => void
}

function HearingCard({ entry: e, colour, leave, highlighted, hideCourt, onNote }: Props) {
  const s = useS()
  const { notes } = useNotes()
  const noteCount = useMemo(() => notes.reduce((n, x) => (x.caseId === e.caseId && !x.deleted ? n + 1 : n), 0), [notes, e.caseId])
  const [more, setMore] = useState(false)

  const misc = e.kind === 'misc'
  const hasResult = !!(e.outcome || e.notes)

  useListNoVersion()
  const listNo = misc ? (e.portalSynced ? e.miscListNo ?? listNoOf(e.caseId, e.date) : undefined) : listNoOf(e.caseId, e.date) ?? leave?.causeListNo ?? undefined
  const notPast = e.date >= todayKey()
  const canLook = notPast && (misc ? !!e.portalSynced && e.upcoming : e.caseStatus !== 'Decided' && e.caseStatus !== 'Withdrawn')
  const judge = leave?.judgeName || e.judgeName
  const vcLink = leave?.vcLink || e.vcLink || undefined
  const badges = badgesOf(e)

  const [vcNote, setVcNote] = useState<'copied' | 'failed' | null>(null)
  const noteTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (noteTimer.current) clearTimeout(noteTimer.current) }, [])
  const flash = (v: 'copied' | 'failed') => {
    setVcNote(v)
    if (noteTimer.current) clearTimeout(noteTimer.current)
    noteTimer.current = setTimeout(() => setVcNote(null), 1800)
  }
  const joinVc = () => { if (vcLink) openVc(vcLink).then(ok => { if (!ok) flash('failed') }) }
  const copyVc = () => { if (vcLink) copyText(vcLink.trim()).then(ok => flash(ok ? 'copied' : 'failed')) }
  const showVc = !!vcLink?.trim() && e.date >= todayKey()

  const toggle = useCallback(() => setMore(v => !v), [])

  return (
    <View style={s.card}>
      <View style={[s.bar, { backgroundColor: colour }]} />
      <View style={s.body}>
        <Tappable onPress={toggle} pressedScale={0.99} accessible={false}>
          <View style={s.top}>
            {hideCourt ? null : (
              <View style={[s.chip, { backgroundColor: colour }]}>
                <Text style={[s.chipText, { color: readable(colour).ink }]} numberOfLines={1}>{e.court}</Text>
              </View>
            )}
            {e.courtNo ? <View style={s.courtNo}><View style={s.noSlack}><Text style={s.courtNoText} numberOfLines={1} ellipsizeMode="clip">{`Court\u00A0No.\u00A0${e.courtNo}`}</Text></View></View> : null}
            {misc ? <View style={s.miscTag}><Text style={s.miscTagText} numberOfLines={1}>Misc. application</Text></View> : null}
            {listNo ? (
              <View style={s.listNo}>
                <View style={s.noSlack}><Text key={String(listNo)} style={s.listNoText} numberOfLines={1} ellipsizeMode="clip">{`List\u00A0no.\u00A0${listNo}`}</Text></View>
                {canLook ? <ListNoRefresh caseId={e.caseId} date={e.date} hasNumber /> : null}
              </View>
            ) : canLook ? <ListNoRefresh caseId={e.caseId} date={e.date} hasNumber={false} /> : null}
            {!e.upcoming ? <View style={s.heard}><Text style={s.heardText}>Heard</Text></View> : null}
          </View>

          {misc ? (
            <>
              <Text style={s.title}>{e.applicationType}</Text>
              <Text style={s.caseNo}>Filed in: {[e.caseTitle, e.caseNo].filter(Boolean).join(' • ')}</Text>
            </>
          ) : (
            <>
              <Text style={s.title}>{e.caseTitle}</Text>
              {e.caseNo ? <Text style={s.caseNo}>{e.caseNo}</Text> : null}
            </>
          )}

          {leave?.onLeave ? (
            <View style={s.leave}>
              <Text style={s.leaveText}>{leaveNotice(leave)}</Text>
            </View>
          ) : null}

          <Expand open={!more}>
            <View style={s.details}>
              <Line label="Judge" value={judge} />
              <Line label="Room" value={roomOf(e)} />
              <Line label="Client" value={e.clientName} />
            </View>
          </Expand>
        </Tappable>

        {hasResult ? (
          <View style={[s.result, { backgroundColor: withAlpha(colour, 0.08), borderColor: withAlpha(colour, 0.3) }]}>
            <Line inset label="Outcome" value={e.outcome} />
            <Line inset label={misc ? 'Hearing note' : 'Notes'} value={e.notes} />
          </View>
        ) : null}

        {showVc ? (
          <View style={[s.vcPill, { backgroundColor: theme.brand }]}>
            <Tappable onPress={joinVc} pressedScale={0.97} accessibilityRole="button" accessibilityLabel="Join video conference" style={s.vcJoin}>
              <Icon name="video" size={15} color={theme.onBrand} />
              <Text style={s.vcJoinText}>Join VC</Text>
            </Tappable>
            <View style={s.vcDivider} />
            <Tappable onPress={copyVc} pressedScale={0.9} accessibilityRole="button" accessibilityLabel={vcNote === 'copied' ? 'Link copied' : 'Copy video conference link'} style={s.vcCopy}>
              <Icon name={vcNote === 'copied' ? 'check' : 'copy'} size={14} color={theme.onBrand} />
            </Tappable>
          </View>
        ) : null}
        {showVc && vcNote === 'failed' ? <Text style={s.vcFail}>Could not copy or open the link</Text> : null}

        <Expand open={more}>
          <View style={s.full}>
            {badges.length ? <View style={s.badges}>{badges.map(t => <View key={t} style={s.badge}><Text style={s.badgeText}>{t}</Text></View>)}</View> : null}
            <DetailTable
              fields={misc ? applicationFields(e) : hearingFields(e, { judge, vcLink, listNo }).filter(([label]) => label !== 'VC Link')}
              trail={canLook && !misc && listNo ? { 'Cause List No': <ListNoRefresh caseId={e.caseId} date={e.date} hasNumber /> } : undefined}
            />
            {misc ? null : <DetailTable title={CHEQUE_TITLE} fields={chequeFields(e)} />}
            <HistoryPanel
              items={misc ? e.applicationHearings : e.caseHistory}
              next={misc ? e.applicationNext : e.caseNext}
              showNext={!misc || !!e.applicationNext || !e.disposedOn}
              current={e.date}
              caseId={e.caseId}
              misc={misc}
            />
          </View>
        </Expand>

        <View style={s.actions}>
          <Tappable onPress={toggle} pressedScale={0.96} accessibilityRole="button" accessibilityState={{ expanded: more }} style={s.more}>
            <Text style={s.moreText}>{more ? 'Show less' : 'More details'}</Text>
            <Chevron open={more} size={16} color={theme.brand} />
          </Tappable>
          {onNote ? (
            <Tappable onPress={() => onNote(e, noteCount === 0)} pressedScale={0.96} accessibilityRole="button" accessibilityLabel="Notes for this case" style={s.more}>
              <Icon name="note" size={16} color={theme.brand} />
              <Text style={s.moreText}>{noteCount ? `Notes (${noteCount})` : 'Add note'}</Text>
            </Tappable>
          ) : null}
        </View>
      </View>
    </View>
  )
}

const useS = makeStyles(() => StyleSheet.create({
  card: { flexDirection: 'row', backgroundColor: theme.card, borderRadius: radius.md, borderWidth: 1.5, borderColor: theme.line, overflow: 'hidden', marginBottom: 12, ...cardShadow },
  bar: { width: 6 },
  body: { flex: 1, padding: 14 },
  // No wrapping: the row never grows taller. The court-name chip (flexShrink 1) gives up space
  // first; the Court No. / List no. chips keep their full width.
  top: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
  chip: { flexShrink: 1, minWidth: 0, borderRadius: 8, paddingHorizontal: 9, paddingVertical: 3, maxWidth: '45%' },
  chipText: { ...font.caption, fontWeight: '700' },
  courtNo: { flexShrink: 0, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2, backgroundColor: theme.brandSoft, borderWidth: 1, borderColor: theme.line },
  courtNoText: { flexShrink: 0, ...font.caption, letterSpacing: 0, fontVariant: font.digits, fontWeight: '700', color: theme.ink },
  miscTag: { flexShrink: 1, minWidth: 0, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2, backgroundColor: theme.brandSoft, borderWidth: 1, borderColor: theme.line },
  miscTagText: { ...font.caption, fontWeight: '700', color: theme.ink },
  heard: { marginLeft: 'auto', flexShrink: 0, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2, borderWidth: 1, borderColor: theme.line },
  heardText: { flexShrink: 0, ...font.caption, fontWeight: '700', color: theme.muted },
  listNo: { flexDirection: 'row', alignItems: 'center', gap: 1, flexShrink: 0, flexGrow: 0, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2, backgroundColor: theme.brandSoft, borderWidth: 1, borderColor: theme.line },
  // Android can lay text out a hair narrower than it measured it, which wraps or cuts the last
  // character. The wrapper adds 2px of room and the text stretches into it; it stays on one line.
  noSlack: { flexShrink: 0, paddingRight: 4 },
  listNoText: { flexShrink: 0, ...font.caption, letterSpacing: 0, fontVariant: font.digits, fontWeight: '700', color: theme.ink },
  title: { ...font.title, fontWeight: '700', color: theme.ink },
  caseNo: { ...font.small, color: theme.muted, marginTop: 2 },
  leave: { backgroundColor: theme.dangerSoft, borderRadius: 8, padding: 8, marginTop: 8 },
  leaveText: { color: theme.danger, ...font.captionLong, fontWeight: '600' },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 },
  badge: { borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 2, backgroundColor: theme.brandSoft, borderWidth: 1, borderColor: theme.line },
  badgeText: { ...font.caption, fontWeight: '600', color: theme.ink },
  full: { marginTop: 10 },
  details: { marginTop: 10, gap: 5 },
  line: { flexDirection: 'row' },
  label: { width: LABEL_W, flexShrink: 0, ...font.captionLong, color: theme.muted },
  labelInset: { width: LABEL_W - RESULT_INSET },
  value: { flex: 1, minWidth: 0, ...font.small, color: theme.ink },
  result: { marginTop: 10, borderRadius: radius.sm, borderWidth: 1, paddingVertical: 9, paddingHorizontal: RESULT_PAD, gap: 5 },
  vcPill: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', borderRadius: radius.pill, marginTop: 8, overflow: 'hidden' },
  vcJoin: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingLeft: 11, paddingRight: 9, paddingVertical: 4 },
  vcJoinText: { ...font.caption, fontWeight: '700', color: theme.onBrand },
  vcDivider: { width: 1, alignSelf: 'stretch', marginVertical: 5, backgroundColor: theme.onBrandMuted },
  vcCopy: { paddingHorizontal: 9, paddingVertical: 4 },
  vcFail: { ...font.caption, color: theme.danger, marginTop: 4 },
  actions: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: 18, marginTop: 8 },
  more: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4 },
  moreText: { ...font.small, fontWeight: '700', color: theme.brand },
}))

export default React.memo(HearingCard)
