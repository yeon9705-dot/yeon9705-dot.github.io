// 저장 대기열: 저장을 누르면 바로 글 화면으로 가고, 커밋은 뒤에서 한 건씩 해요.
// - IndexedDB(`save-queue`)에 보관해요. 탭을 닫거나 새로고침해도 남아서, 다음에 「이어서 저장」할 수 있어요.
// - 한 번에 하나씩: 다른 탭과는 Web Locks(`save-queue-run`)로 순서를 지켜요.
// - 같은 글을 다시 저장하면 대기 중인 것은 교체, 진행 중이면 끝난 뒤 이어서 → 마지막 저장본이 최종본.
// - 삭제(휴지통 이동)도 같은 줄에 서서, 진행 중인 저장이 끝난 뒤 실행돼요.
// - 실패하면 그 탭의 대기열은 멈추고, 상태 칩에서 「다시 시도 / 버리기」를 골라요.
import { useSyncExternalStore } from 'react'
import { get, set } from 'idb-keyval'
import { isAdmin } from './admin.js'
import { markPending, clearPending } from './store.js'
import { CancelledError } from './retry.js'
import { isTomb } from './tombstones.js'

const KEY = 'save-queue'
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`)
export const TAB = uid()
const hasLocks = typeof navigator !== 'undefined' && !!navigator.locks
const bc = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('save-queue') : null

// 이 탭이 살아 있다는 표시 (탭이 닫히면 브라우저가 자동으로 풀어요)
const TAB_LOCK = 'save-queue-tab:'
if (hasLocks) navigator.locks.request(`${TAB_LOCK}${TAB}`, () => new Promise(() => {}))

let items = [] // IndexedDB의 사본 (모든 탭의 항목)
let orphans = [] // 주인 탭이 사라진 항목 → 「이어서 저장」 대기
let working = false
const cancelled = new Set() // 진행 중에 휴지통으로 옮겨진 저장 (PUT·ref 업데이트 직전에 멈춰요)
const subs = new Set()
let snap = { items, orphans, working }
function emit() {
  snap = { items, orphans, working }
  subs.forEach((f) => f())
}
export function useSaveQueue() {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f) }, () => snap)
}

const edit = (fn) => (hasLocks ? navigator.locks.request('save-queue-edit', fn) : fn())
async function readAll() {
  try { return (await get(KEY)) || [] } catch (e) { return [] }
}
async function writeAll(list) {
  await set(KEY, list)
  items = list
  bc?.postMessage('changed')
}

async function liveTabs() {
  if (!hasLocks) return new Set([TAB])
  const q = await navigator.locks.query()
  return new Set([...q.held, ...q.pending].map((l) => l.name).filter((n) => n.startsWith(TAB_LOCK)).map((n) => n.slice(TAB_LOCK.length)))
}

// IndexedDB를 다시 읽고 주인 없는 항목을 찾아요.
export async function refresh() {
  items = await readAll()
  const live = await liveTabs()
  live.add(TAB)
  orphans = items.filter((it) => !live.has(it.owner) && !(it.kind === 'save' && isTomb(it.postId)))
  emit()
}
if (bc) bc.onmessage = (e) => {
  // 다른 탭이 휴지통으로 옮긴 글: 이 탭에서 진행 중인 저장도 멈춰요
  if (e.data?.cancel) items.forEach((it) => { if (it.postId === e.data.cancel && it.status === 'running') cancelled.add(it.key) })
  refresh()
}

// 저장·삭제 요청. 화면(메모리)에는 즉시 반영하고, IndexedDB 기록과 커밋은 뒤에서 해요.
// kind: 'save' | 'delete'. save면 post.isPublic 으로 공개/비공개가 정해져요.
export function enqueue(kind, post, { wasPrivate = false, isNew = false } = {}) {
  const id = String(post.id)
  if (isTomb(id)) return Promise.resolve() // 영구 삭제한 글은 저장하지 않아요
  const item = {
    key: uid(), postId: id, kind, post,
    target: kind === 'save' ? (post.isPublic === false ? 'private' : 'public') : null,
    wasPrivate, isNew, owner: TAB, status: 'pending', error: '', at: Date.now(),
  }
  // 대기 중(진행 중이 아닌) 같은 글은 교체
  items = [...items.filter((it) => !(it.postId === id && it.status !== 'running')), item]
  emit()
  return edit(async () => {
    const list = await readAll()
    await writeAll([...list.filter((it) => !(it.postId === id && it.status !== 'running')), item])
  }).then(() => { emit(); kick() })
}

async function run(item) {
  const v = await import('./visibility.js')
  const guard = () => { if (cancelled.has(item.key) || isTomb(item.postId)) throw new CancelledError() }
  guard()
  // 예전 버전이 남긴 삭제 항목: 휴지통 이동으로 처리
  if (item.kind === 'delete') return v.applyTrashOps([{ kind: 'trash', id: item.postId }]).then((r) => ({ unpublished: r.unpublished.length > 0 }))
  if (item.target === 'private') return v.savePrivate(item.post, { guard })
  return v.savePublic(item.post, { wasPrivate: item.wasPrivate, isNew: item.isNew, guard })
}

// 끝난 뒤 화면 기록 정리 (대기열에서 빼기 전에 해서 화면이 깜빡이지 않게)
function after(item, res) {
  if (item.kind === 'delete') { if (res?.unpublished) markPending('remove', null, item.postId); else clearPending(item.postId) }
  else if (item.target === 'private') clearPending(item.postId) // 공개본 기록이 비공개 글을 덮지 않게
  else markPending('upsert', res)
}

async function step() {
  let item = null
  let again = false
  await edit(async () => {
    const list = await readAll()
    const mine = list.filter((it) => it.owner === TAB)
    if (mine.some((it) => it.status === 'error')) return // 실패한 것이 있으면 멈춤
    // 영구 삭제한 글의 저장은 버려요
    const dead = list.filter((it) => it.kind === 'save' && isTomb(it.postId) && it.status !== 'running')
    if (dead.length) { await writeAll(list.filter((it) => !dead.includes(it))); again = true; return }
    item = mine.find((it) => it.status === 'pending') || null
    if (item) {
      item.status = 'running'
      await writeAll(list)
    }
  })
  emit()
  if (again) return true
  if (!item) return false
  try {
    const res = await run(item)
    after(item, res)
    await edit(async () => { await writeAll((await readAll()).filter((it) => it.key !== item.key)) })
  } catch (e) {
    await edit(async () => {
      const list = await readAll()
      if (e?.cancelled) { await writeAll(list.filter((x) => x.key !== item.key)); return } // 조용히 빼요
      const it = list.find((x) => x.key === item.key)
      if (it) { it.status = 'error'; it.error = e?.message || String(e) }
      await writeAll(list)
    })
  } finally {
    cancelled.delete(item.key)
  }
  emit()
  return true
}

// 대기열 돌리기 (관리자일 때만)
export async function kick() {
  if (working || !isAdmin()) return
  working = true
  emit()
  try {
    for (;;) {
      const more = await (hasLocks ? navigator.locks.request('save-queue-run', step) : step())
      if (!more) break
    }
  } finally {
    working = false
    emit()
  }
}

export async function retry(key) {
  await edit(async () => {
    const list = await readAll()
    const it = list.find((x) => x.key === key)
    if (it) { it.status = 'pending'; it.error = ''; it.owner = TAB }
    await writeAll(list)
  })
  emit()
  kick()
}

export async function discard(keys) {
  const ks = new Set([].concat(keys))
  await edit(async () => { await writeAll((await readAll()).filter((it) => !ks.has(it.key))) })
  await refresh()
}

// 주인 없는 항목을 이 탭이 이어받아요.
export async function adopt(keys) {
  const ks = new Set([].concat(keys))
  await edit(async () => {
    const list = await readAll()
    list.forEach((it) => { if (ks.has(it.key)) { it.owner = TAB; it.status = 'pending'; it.error = '' } })
    await writeAll(list.filter((it) => !(ks.has(it.key) && it.kind === 'save' && isTomb(it.postId))))
  })
  await refresh()
  kick()
}

// 이 탭에서 아직 끝나지 않은 저장이 있나 (창 닫기 경고용)
export const busyHere = () => items.some((it) => it.owner === TAB && (it.status === 'pending' || it.status === 'running'))

// 휴지통 이동·영구 삭제 전에 그 글의 저장을 멈춰요 (모든 탭의 항목).
// 대기 중인 것은 IndexedDB에서 빼고, 진행 중인 것은 커밋 직전에 멈추게 표시해요.
// 반환: 빼 버린 저장 중 가장 마지막 글 내용 (아무 데도 없는 새 글을 휴지통 사본으로 쓰려고)
export async function holdSaves(id) {
  const k = String(id)
  let last = null
  items.forEach((it) => { if (it.postId === k && it.status === 'running') cancelled.add(it.key) })
  await edit(async () => {
    const list = await readAll()
    const mine = list.filter((it) => it.postId === k && it.kind === 'save')
    mine.forEach((it) => { if (it.status === 'running') cancelled.add(it.key) })
    const drop = mine.filter((it) => it.status !== 'running')
    if (drop.length) last = drop[drop.length - 1].post
    if (drop.length) await writeAll(list.filter((it) => !drop.includes(it)))
  })
  bc?.postMessage({ cancel: k })
  emit()
  return last
}
