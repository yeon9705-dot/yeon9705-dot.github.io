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
import { holdSaves } from './saveQueue.js'
import { addTomb, commitTomb, dropTomb, isTomb, useTombVersion } from './tombstones.js'
import { clearDraft } from './drafts.js'

export const LOCK = 'save-queue-run'
const WAIT_MS = 3 * 60 * 1000
const hasLocks = typeof navigator !== 'undefined' && !!navigator.locks

let overlay = new Map() // id → { state, post, seq }
let pending = new Map() // id → op { kind: 'trash' | 'restore' | 'purge', id, post, seq }
let running = false
let phase = 'idle' // idle | saving | saved
let seq = 0
let savedTimer = null
let failed = [] // 실패한 작업 { op, error } → 「저장 실패」 카드에서 다시 시도/버리기
const subs = new Set()
let snap = { overlay, phase, count: 0, failed }
function emit() {
  snap = { overlay, phase, count: pending.size, failed }
  subs.forEach((f) => f())
}
export function useTrashQueue() {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f) }, () => snap)
}
// 휴지통 글: 저장소의 isDeleted 글에 덧씌운 상태를 반영 (trash → 넣고, live·gone → 빼요)
export function useTrashPosts() {
  const priv = usePrivatePosts()
  const q = useTrashQueue()
  const tv = useTombVersion()
  return useMemo(() => {
    const map = new Map((priv.posts || []).filter((p) => p.isDeleted).map((p) => [String(p.id), p]))
    for (const [id, o] of q.overlay) {
      if (o.state === 'trash') map.set(id, { ...(map.get(id) || o.post), isDeleted: true, deletedAt: map.get(id)?.deletedAt || o.at, wasPublic: map.get(id)?.wasPublic ?? o.post?.isPublic !== false })
      else map.delete(id)
    }
    return [...map.values()].filter((p) => !isTomb(p.id)) // 영구 삭제한 글은 예전 파일에 남아 있어도 숨겨요
  }, [priv, q, tv])
}
export const trashBusy = () => running || pending.size > 0

const STATE = { trash: 'trash', restore: 'live', purge: 'gone' }

function push(kind, post) {
  const id = String(post.id)
  const op = { kind, id, post, seq: ++seq }
  const prev = pending.get(id)
  // 아직 커밋 안 된 이동 → 영구 삭제: 휴지통을 거치지 않은 글도 지워요
  if (kind === 'purge' && (prev?.kind === 'trash' || prev?.viaTrash)) op.viaTrash = true
  // 이동·영구 삭제면 그 글의 저장을 바로 멈추고, 멈춘 저장의 마지막 내용을 받아 둬요
  if (kind !== 'restore') op.held = holdSaves(id).catch(() => null)
  else if (prev?.held) op.held = prev.held
  if (kind === 'purge') { addTomb(id); clearDraft(`post:${id}`).catch(() => {}) }
  else if (isTomb(id)) dropTomb(id)
  failed = failed.filter((f) => f.op.id !== id)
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
  try {
    // 멈춘 저장이 더 새 내용이면 그것으로 사본을 만들어요 (아무 데도 없는 새 글 대비)
    for (const op of batch) {
      const held = op.held ? await op.held : null
      if (held) { op.post = { ...op.post, ...held }; op.fresh = true }
    }
    const v = await import('./visibility.js')
    const res = await v.applyTrashOps(batch.map(({ held, ...op }) => op))
    res.unpublished.forEach((id) => markPending('remove', null, id))
    batch.forEach((op) => { if (op.kind === 'purge' && pending.get(op.id)?.kind !== 'restore') commitTomb(op.id) })
    settle(batch)
    return true
  } catch (e) {
    batch.forEach((op) => { if (op.kind === 'purge' && !pending.has(op.id)) dropTomb(op.id) })
    settle(batch)
    if (!isAdmin()) return false // 로그아웃으로 멈춘 작업은 안내하지 않아요
    // 자동으로 다시 저장하지 않아요: 지우려던 글이 저절로 공개되지 않게, 카드에서 고르게 해요
    const msg = e?.message || String(e)
    failed = [...failed.filter((f) => !batch.some((op) => op.id === f.op.id)), ...batch.filter((op) => !pending.has(op.id)).map(({ held, ...op }) => ({ op, error: msg }))]
    const names = batch.map((op) => op.post?.title || op.id).join(', ')
    toast(`저장에 실패했습니다. 다시 시도해 주세요. (${names}: ${msg})`)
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

// 「저장 실패」 카드
export function retryFailed() {
  const list = failed
  failed = []
  list.forEach(({ op }) => push(op.kind, op.post))
  emit()
}
export function discardFailed() {
  failed = []
  emit()
}

// 로그아웃하면 남은 작업과 덧씌움을 비워요
onLogout(() => {
  pending = new Map()
  overlay = new Map()
  failed = []
  phase = 'idle'
  emit()
})
