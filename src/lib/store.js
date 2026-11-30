// 발행했지만 아직 배포되지 않은 글(「배포 대기」)을 관리자 화면에 바로 보여 주기 위한 기록.
// localStorage `publish-pending` = { [id]: { op: 'upsert' | 'remove', post?, updatedAt, at } }
// 배포본(posts.json)이 따라잡으면 자동으로 지워요.
import { useMemo, useSyncExternalStore } from 'react'
import { useSiteData, loadSiteData } from './siteData.js'
import { useAdmin } from './admin.js'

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

// 배포본이 따라잡은 기록 정리
function reconcile(remote) {
  const pend = read()
  let changed = false
  const byId = new Map((remote || []).map((p) => [String(p.id), p]))
  for (const [id, r] of Object.entries(pend)) {
    const cur = byId.get(id)
    const caught = r.op === 'remove' ? !cur : cur && (!r.updatedAt || String(cur.updatedAt || '') >= String(r.updatedAt))
    if (caught) {
      delete pend[id]
      changed = true
    }
  }
  if (changed) write(pend)
}

// 화면이 쓰는 글 목록: 방문자는 배포본 그대로, 관리자는 배포 대기 기록을 덮어서 보여 줘요.
export function usePosts() {
  const st = useSiteData('posts')
  const admin = useAdmin()
  const pending = useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f) }, () => snapshot)
  return useMemo(() => {
    const remote = Array.isArray(st.data) ? st.data : []
    if (st.status === 'ok') queueMicrotask(() => reconcile(remote))
    if (admin.status !== 'admin') return { status: st.status, posts: remote, pendingIds: new Set() }
    const map = new Map(remote.map((p) => [String(p.id), p]))
    const ids = new Set()
    for (const [id, r] of Object.entries(pending)) {
      ids.add(id)
      if (r.op === 'remove') map.delete(id)
      else if (r.post) map.set(id, r.post)
    }
    return { status: st.status, posts: [...map.values()], pendingIds: ids }
  }, [st, admin.status, pending])
}
