import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AppState } from 'react-native'
import { fetchCaseHearings, fetchCases, fetchCourtPreferences, fetchCourts, fetchHearings, fetchHolidays, fetchJudgeLeaves, fetchMiscApplications, fetchNoHearingDates, errorMessage, errorStatus } from './api'
import { DEMO } from './config'
import { addDays, dateKey, shortDate, todayKey } from './dates'
import { buildEntries, courtsOf, groupByDate } from './hearings'
import { HearingSnapshot, loadHearingCache, saveHearingCache } from './offlineCache'
import { CourtPreferences, HearingEntry, Holiday, JudgeLeave, MiscApplication } from './types'

const FOREGROUND_REFRESH_MS = 3 * 60 * 1000

const MIN_SPINNER_MS = 700

const savedLabel = (ts: number) => {
  const d = new Date(ts)
  return `${shortDate(dateKey(d))}, ${d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
}

export function useHearingData(token: string, userId?: number | string) {
  const [entries, setEntries] = useState<HearingEntry[]>([])
  const [holidays, setHolidays] = useState<Holiday[]>([])
  const [noHearing, setNoHearing] = useState<Set<string>>(new Set())
  const [judgeLeaves, setJudgeLeaves] = useState<JudgeLeave[]>([])
  const [courtNames, setCourtNames] = useState<string[]>([])
  const [courtPrefs, setCourtPrefs] = useState<CourtPreferences | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const saved = useRef<HearingSnapshot | null>(null)
  const savedRead = useRef(false)
  const inFlight = useRef<Promise<void> | null>(null)
  const lastLoaded = useRef(0)

  const shown = useRef<HearingSnapshot | null>(null)

  const show = useCallback((s: HearingSnapshot, today: string) => {
    shown.current = s
    setJudgeLeaves(s.judgeLeaves)
    setHolidays(s.holidays)
    setNoHearing(new Set(s.noHearing))
    setCourtNames([...new Set(s.courts.map(r => (r.court || '').trim()).filter(Boolean))])
    setCourtPrefs(s.courtPrefs ?? null)
    setEntries(buildEntries(s.cases, s.rows, today, s.apps))
  }, [])

  const run = useCallback(async (pull: boolean, silent: boolean) => {
    if (!silent) {
      if (pull) setRefreshing(true)
      else setLoading(true)
      setError('')
      setNotice('')
    }
    const started = Date.now()
    const today = todayKey()
    const keep = !DEMO && userId !== undefined
    try {
      if (keep && !savedRead.current) {
        saved.current = await loadHearingCache(userId)
        savedRead.current = true
        if (saved.current && !pull) { show(saved.current, today); setLoading(false) }
      }
      const old = saved.current
      let miscProblem = false
      // Start everything at once, but show the hearings as soon as the two core requests are in.
      // The slower extras (misc. applications, holidays, leaves ...) are added as each one arrives
      // instead of holding the whole calendar back until the slowest one finishes.
      const holP = fetchHolidays(token).catch(() => null)
      const noHP = fetchNoHearingDates(token).catch(() => null)
      const tableP = fetchCourts(token).catch(() => null)
      const jlP = fetchJudgeLeaves(token).catch(() => null)
      const prefsP = fetchCourtPreferences(token).catch(() => undefined)
      const appsP = fetchMiscApplications(token).catch((e: unknown) => {
        const status = errorStatus(e)
        if (status === 403 || status === 404) return [] as MiscApplication[]
        miscProblem = true
        return null
      })
      const [cases, rows] = await Promise.all([fetchCases(token), fetchHearings(token, addDays(today, -400), addDays(today, 800))])
      const fresh: HearingSnapshot = {
        savedAt: Date.now(),
        cases, rows,
        apps: old?.apps || [],
        holidays: old?.holidays || [],
        noHearing: old?.noHearing || [],
        courts: old?.courts || [],
        judgeLeaves: old?.judgeLeaves || [],
        courtPrefs: old?.courtPrefs ?? null,
      }
      show(fresh, today)
      setLoading(false)
      await Promise.all([
        holP.then(hol => { if (Array.isArray(hol)) { fresh.holidays = hol; setHolidays(hol) } }),
        noHP.then(noH => { if (Array.isArray(noH)) { fresh.noHearing = noH; setNoHearing(new Set(noH)) } }),
        tableP.then(table => { if (Array.isArray(table)) { fresh.courts = table; setCourtNames([...new Set(table.map(r => (r.court || '').trim()).filter(Boolean))]) } }),
        jlP.then(jl => { if (Array.isArray(jl)) { fresh.judgeLeaves = jl; setJudgeLeaves(jl) } }),
        prefsP.then(prefs => { if (prefs !== undefined) { fresh.courtPrefs = prefs; setCourtPrefs(prefs) } }),
        appsP.then(apps => {
          if (!Array.isArray(apps)) return
          fresh.apps = apps
          setEntries(buildEntries(fresh.cases, fresh.rows, today, apps))
        }),
      ])
      fresh.savedAt = Date.now()
      if (miscProblem) setNotice('Miscellaneous applications could not be loaded, so they are missing from the calendar.')
      if (keep) { saved.current = fresh; saveHearingCache(userId, fresh) }
      lastLoaded.current = Date.now()
    } catch (e) {
      const old = saved.current
      if (!silent && old) {
        show(old, today)
        setNotice(`${errorStatus(e) === 0 ? 'You are offline' : 'Could not refresh'}. Showing the hearings saved on this phone on ${savedLabel(old.savedAt)}.`)
      } else if (!silent) {
        setError(errorMessage(e, 'Could not load hearings'))
      }
    } finally {
      if (!silent) {
        setLoading(false)
        if (pull) {
          const left = MIN_SPINNER_MS - (Date.now() - started)
          if (left > 0) await new Promise(r => setTimeout(r, left))
        }
        setRefreshing(false)
      }
    }
  }, [token, userId, show])

  const load = useCallback((pull = false, silent = false): Promise<void> => {
    if (inFlight.current) {
      if (pull && !silent) {
        setRefreshing(true)
        inFlight.current.finally(() => setTimeout(() => setRefreshing(false), 300))
      }
      return inFlight.current
    }
    const p = run(pull, silent).finally(() => { inFlight.current = null })
    inFlight.current = p
    return p
  }, [run])

  useEffect(() => {
    let live = true
    queueMicrotask(() => { if (live) load() })
    return () => { live = false }
  }, [load])

  useEffect(() => {
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active' && Date.now() - lastLoaded.current > FOREGROUND_REFRESH_MS) load(false, true)
    })
    return () => sub.remove()
  }, [load])

  const reloadCase = useCallback(async (caseId: number, misc: boolean) => {
    const base = shown.current
    if (!base) return
    const today = todayKey()
    let next: HearingSnapshot
    if (misc) {
      const apps = await fetchMiscApplications(token).catch((e: unknown) => {
        const status = errorStatus(e)
        if (status === 403 || status === 404) return [] as MiscApplication[]
        throw e
      })
      next = { ...base, savedAt: Date.now(), apps: [...base.apps.filter(a => a.caseId !== caseId), ...apps.filter(a => a.caseId === caseId)] }
    } else {
      const from = addDays(today, -400)
      const to = addDays(today, 800)
      const rows = (await fetchCaseHearings(token, caseId)).filter(r => r.date >= from && r.date <= to)
      next = { ...base, savedAt: Date.now(), rows: [...base.rows.filter(r => r.caseId !== caseId), ...rows] }
    }
    show(next, today)
    if (!DEMO && userId !== undefined) { saved.current = next; saveHearingCache(userId, next) }
  }, [token, userId, show])

  const byDate = useMemo(() => groupByDate(entries), [entries])
  const holidayByDate = useMemo(() => new Map(holidays.map(h => [h.date, h])), [holidays])
  const courts = useMemo(() => {
    const used = courtsOf(entries)
    return [...used, ...courtNames.filter(c => !used.includes(c))]
  }, [entries, courtNames])

  const preferredCourts = useMemo(() => {
    if (!courtPrefs?.custom) return []
    const names = [...new Set(courtPrefs.effective.map(p => (p.court || '').trim()).filter(Boolean))]
    return courtNames.length ? names.filter(c => courtNames.includes(c)) : names
  }, [courtPrefs, courtNames])

  return { entries, byDate, judgeLeaves, courts, preferredCourts, holidayByDate, noHearing, loading, refreshing, error, notice, reload: () => load(true), reloadCase }
}
