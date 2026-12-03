// 발행했지만 아직 배포되지 않은 글(「배포 대기」)을 관리자 화면에 바로 보여 주기 위한 기록.
// localStorage `publish-pending` = { [id]: { op: 'upsert' | 'remove', post?, updatedAt, at } }
// 배포본(posts.json)이 따라잡으면 자동으로 지워요.
import { useMemo, useSyncExternalStore } from 'react'
import { useSiteData, loadSiteData } from './siteData.js'
import { useAdmin } from './admin.js'
import { usePrivatePosts } from './privateNotes.js'
import { useSaveQueue } from './saveQueue.js'
import { useTrashQueue } from './trashQueue.js'
import { isTomb, useTombVersion } from './tombstones.js'

// 공개본 내림 기록은 배포본에서 사라져도 30분은 유지 (발행 직후 지운 글이 뒤늦은 배포로 잠깐 다시 보이지 않게)
const REMOVE_KEEP_MS = 30 * 60 * 1000

const KEY = 'publish-pending'
const subs = new Set()
let snapshot = read()
function read() {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}')
  } catch (e) {
    return {}
  }
}
function write(obj) {
  try { localStorage.setItem(KEY, JSON.stringify(obj)) } catch (e) { /* 용량 초과 등 */ }
  snapshot = obj
  subs.forEach((f) => f())
}

export function markPending(op, post, id) {
  const key = String(id ?? post?.id)
  write({ ...read(), [key]: { op, post: op === 'upsert' ? post : undefined, updatedAt: post?.updatedAt || null, at: Date.now() } })
  setTimeout(() => loadSiteData('posts', true), 60000) // 1분 뒤 배포본 다시 확인
}

// 기록 하나 지우기 (비공개로 바꾼 글의 옛 공개본 기록이 비공개 글을 덮지 않게)
export function clearPending(id) {
  const pend = read()
  if (!(String(id) in pend)) return
  delete pend[String(id)]
  write(pend)
}

// 배포본이 따라잡은 기록 정리
function reconcile(remote) {
  const pend = read()
  let changed = false
  const byId = new Map((remote || []).map((p) => [String(p.id), p]))
  for (const [id, r] of Object.entries(pend)) {
    const cur = byId.get(id)
    const caught = r.op === 'remove' ? !cur && Date.now() - (r.at || 0) >= REMOVE_KEEP_MS : cur && (!r.updatedAt || String(cur.updatedAt || '') >= String(r.updatedAt))
    if (caught) {
      delete pend[id]
      changed = true
    }
  }
  if (changed) write(pend)
}

// 화면이 쓰는 글 목록.
// - 방문자: 배포본(posts.json) 그대로. 비공개 글은 애초에 여기 없어요.
// - 관리자: 배포본 → 비공개 글(🔒) → 배포 대기 기록 → 저장 대기열 순서로 덮어서, 방금 저장한 내용이 바로 보여요.
export function usePosts() {
  const st = useSiteData('posts')
  const admin = useAdmin()
  const pending = useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f) }, () => snapshot)
  const priv = usePrivatePosts()
  const queue = useSaveQueue()
  const tq = useTrashQueue()
  const tv = useTombVersion()
  return useMemo(() => {
    const remote = Array.isArray(st.data) ? st.data : []
    if (st.status === 'ok') queueMicrotask(() => reconcile(remote))
    const none = new Set()
    if (admin.status !== 'admin') return { status: st.status, posts: remote, pendingIds: none, savingIds: none, privateError: '' }
    const map = new Map(remote.map((p) => [String(p.id), p]))
    for (const p of priv.posts || []) {
      // 휴지통 글은 목록·홈·이전/다음 글 어디에도 보이지 않게 (배포 지연 중인 공개본도 가려요)
      if (p.isDeleted) map.delete(String(p.id))
      else map.set(String(p.id), { ...p, isPublic: false })
    }
    const ids = new Set()
    const livePrivate = new Set((priv.posts || []).filter((p) => !p.isDeleted).map((p) => String(p.id)))
    for (const [id, r] of Object.entries(pending)) {
      // 공개본 내림 기록은 휴지통에서 복원한 비공개 글을 가리지 않게
      if (r.op === 'remove' && livePrivate.has(id)) continue
      ids.add(id)
      if (r.op === 'remove') map.delete(id)
      else if (r.post) map.set(id, r.post)
    }
    const saving = new Set()
    for (const it of queue.items) {
      saving.add(it.postId)
      if (it.kind === 'delete') map.delete(it.postId)
      else map.set(it.postId, { ...it.post, isPublic: it.target !== 'private' })
    }
    // 휴지통 작업 덧씌움: 휴지통·영구 삭제는 숨기고, 복원은 비공개 글로 바로 보여요
    for (const [id, o] of tq.overlay) {
      if (o.state === 'live') map.set(id, { ...o.post, isPublic: false, isDeleted: undefined, deletedAt: undefined })
      else map.delete(id)
    }
    // 영구 삭제한 글: 예전 파일·배포 지연으로 남아 있어도 숨겨요
    for (const id of [...map.keys()]) if (isTomb(id)) map.delete(id)
    return { status: st.status, posts: [...map.values()], pendingIds: ids, savingIds: saving, privateError: priv.error }
  }, [st, admin.status, pending, priv, queue, tq, tv])
}
