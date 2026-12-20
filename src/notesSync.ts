import * as api from './api'
import { Note } from './types'

export const tombstone = (n: Note, at: number): Note => ({ id: n.id, title: '', body: '', caseId: null, caseTitle: null, createdAt: n.createdAt, updatedAt: at, deleted: true, synced: n.synced })

const fromServer = (s: api.ServerNote): Note => s.deleted
  ? { id: s.id, title: '', body: '', caseId: null, caseTitle: null, createdAt: s.createdAt, updatedAt: s.updatedAt, deleted: true, synced: s.updatedAt }
  : {
      id: s.id, title: s.title || '', body: s.body || '', ink: s.ink || undefined, pinned: !!s.pinned,
      caseId: s.caseId ?? null, caseTitle: s.caseTitle ?? null, createdAt: s.createdAt, updatedAt: s.updatedAt, synced: s.updatedAt,
    }

export const isDirty = (n: Note) => n.synced !== n.updatedAt && !!(n.deleted || n.title || n.body || n.ink)

function merge(local: Note[], server: api.ServerNote[]): Note[] {
  const out = new Map(local.map(n => [n.id, n]))
  for (const s of server) {
    const mine = out.get(s.id)
    if (!mine || s.updatedAt > mine.updatedAt) out.set(s.id, fromServer(s))
    else if (s.updatedAt === mine.updatedAt) out.set(s.id, { ...mine, synced: s.updatedAt })
  }
  return [...out.values()].filter(n => !(n.deleted && n.synced === n.updatedAt))
}

export function reconcile(current: Note[], snapshot: Note[], result: Note[]): Note[] {
  const snap = new Map(snapshot.map(n => [n.id, n]))
  const res = new Map(result.map(n => [n.id, n]))
  const have = new Set(current.map(n => n.id))
  const out: Note[] = []
  for (const n of current) {
    const was = snap.get(n.id)
    if (was && was.updatedAt === n.updatedAt && was.synced === n.synced) {
      const r = res.get(n.id)
      if (r) out.push(r)
    } else out.push(n)
  }
  for (const r of result) if (!snap.has(r.id) && !have.has(r.id)) out.push(r)
  return out
}

interface PushResult { notes: Note[]; failed: boolean }

async function push(token: string, list: Note[], isCurrent: () => boolean): Promise<PushResult> {
  let notes = list
  let failed = false
  for (const n of list) {
    if (!isDirty(n)) continue
    if (!isCurrent()) return { notes, failed: true }
    try {
      const stored = n.deleted ? await api.deleteNoteOnServer(token, n.id, n.updatedAt) : await api.saveNoteOnServer(token, n)
      const next = stored.updatedAt > n.updatedAt ? fromServer(stored) : { ...n, synced: n.updatedAt }
      notes = notes.map(x => (x.id === n.id ? next : x))
    } catch (e) {
      failed = true
      const status = api.errorStatus(e)
      if (!(status !== undefined && status >= 400 && status < 500 && status !== 401 && status !== 409 && status !== 429)) break
    }
  }
  return { notes: notes.filter(n => !(n.deleted && n.synced === n.updatedAt)), failed }
}

export async function sync(token: string, local: Note[], isCurrent: () => boolean): Promise<PushResult | null> {
  let server: api.ServerNote[]
  try { server = await api.fetchNotes(token) } catch { return null }
  if (!isCurrent()) return null
  return push(token, merge(local, server), isCurrent)
}
