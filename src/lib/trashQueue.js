// 휴지통 작업 대기열: 누르면 화면은 0.1초 안에 바뀌고, 커밋은 뒤에서 해요.
// - 저장소에서 읽은 실제 상태는 그대로 두고, 글마다 「바라는 최종 상태」(trash / live / gone)를 덧씌워 보여 줘요.
//   실패하면 덧씌운 것만 걷어내면 이전 상태로 돌아가요.
// - 커밋은 한 번에 하나. 진행되는 동안 쌓인 작업은 모아서 다음 커밋 1개로, 같은 글은 마지막 작업만 남겨요.
// - 글 저장(saveQueue)·다른 탭과는 Web Locks `save-queue-run` 하나로 줄을 세워요. 3분 넘게 기다리면 포기하고 안내해요.
import { useMemo, useSyncExternalStore } from 'react'
import { isAdmin, onLogout } from './admin.js'
import { markPending } from './store.js'
import { usePrivatePosts } from './privateNotes.js'
import { toast } from '../components/ui.jsx'

export const LOCK = 'save-queue-run'
const WAIT_MS = 3 * 60 * 1000
const hasLocks = typeof navigator !== 'undefined' && !!navigator.locks

let overlay = new Map() // id → { state, post, seq }
let pending = new Map() // id → op { kind: 'trash' | 'restore' | 'purge', id, post, seq }
let running = false
let phase = 'idle' // idle | saving | saved
let seq = 0
let savedTimer = null
const subs = new Set()
let snap = { overlay, phase, count: 0 }
function emit() {
  snap = { overlay, phase, count: pending.size }
  subs.forEach((f) => f())
}
export function useTrashQueue() {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f) }, () => snap)
}
// 휴지통 글: 저장소의 isDeleted 글에 덧씌운 상태를 반영 (trash → 넣고, live·gone → 빼요)
export function useTrashPosts() {
  const priv = usePrivatePosts()
  const q = useTrashQueue()
  return useMemo(() => {
    const map = new Map((priv.posts || []).filter((p) => p.isDeleted).map((p) => [String(p.id), p]))
    for (const [id, o] of q.overlay) {
      if (o.state === 'trash') map.set(id, { ...(map.get(id) || o.post), isDeleted: true, deletedAt: map.get(id)?.deletedAt || o.at, wasPublic: map.get(id)?.wasPublic ?? o.post?.isPublic !== false })
      else map.delete(id)
    }
    return [...map.values()]
  }, [priv, q])
}
export const trashBusy = () => running || pending.size > 0

const STATE = { trash: 'trash', restore: 'live', purge: 'gone' }

function push(kind, post) {
  const id = String(post.id)
  const op = { kind, id, post, seq: ++seq }
  overlay = new Map(overlay).set(id, { state: STATE[kind], post, seq: op.seq, at: new Date().toISOString() })
  pending.set(id, op) // 같은 글은 마지막 작업만
  clearTimeout(savedTimer)
  phase = 'saving'
  emit()
  queueMicrotask(kick)
}

export const trashPost = (post) => push('trash', post)
export const restorePost = (post) => push('restore', post)
export const purgePosts = (posts) => posts.forEach((p) => push('purge', p))

// 이 묶음의 덧씌움을 걷어요 (그사이 같은 글에 새 작업이 들어왔으면 그대로 둬요)
function settle(batch) {
  const next = new Map(overlay)
  batch.forEach((op) => { if (next.get(op.id)?.seq === op.seq) next.delete(op.id) })
  overlay = next
}

async function runBatch() {
  const batch = [...pending.values()]
  pending = new Map()
  emit()
  const v = await import('./visibility.js')
  try {
    const res = await v.applyTrashOps(batch)
    res.unpublished.forEach((id) => markPending('remove', null, id))
    settle(batch)
    return true
  } catch (e) {
    settle(batch)
    if (!isAdmin()) return false // 로그아웃으로 멈춘 작업은 안내하지 않아요
    const names = batch.map((op) => op.post?.title || op.id).join(', ')
    toast(`저장에 실패했습니다. 다시 시도해 주세요. (${names}: ${e?.message || e})`)
    return false
  } finally {
    emit()
  }
}

async function kick() {
  if (running || !pending.size || !isAdmin()) return
  running = true
  let ok = true
  try {
    while (pending.size) {
      if (hasLocks) {
        try {
          await navigator.locks.request(LOCK, { signal: AbortSignal.timeout(WAIT_MS) }, async () => { ok = (await runBatch()) && ok })
        } catch (e) {
          if (e?.name !== 'TimeoutError' && e?.name !== 'AbortError') throw e
          const lost = [...pending.values()]
          pending = new Map()
          settle(lost)
          ok = false
          toast('다른 저장이 3분 넘게 끝나지 않아 휴지통 작업을 멈췄어요. 새로고침한 뒤 다시 시도해 주세요.')
        }
      } else {
        ok = (await runBatch()) && ok
      }
    }
  } finally {
    running = false
    phase = ok ? 'saved' : 'idle'
    emit()
    if (ok) savedTimer = setTimeout(() => { if (!trashBusy()) { phase = 'idle'; emit() } }, 2000)
  }
}

// 로그아웃하면 남은 작업과 덧씌움을 비워요
onLogout(() => {
  pending = new Map()
  overlay = new Map()
  phase = 'idle'
  emit()
})
