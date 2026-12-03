// 영구 삭제한 글 id 기록 (tombstone)
// - 영구 삭제를 누르면 메모리에 바로 기록, 커밋이 성공하면 localStorage에 7일 보관, 실패하면 기록 취소
// - 기록된 글은 저장·발행·「끝나지 않은 저장」 복구를 모두 버리고, 화면에서도 숨겨요 (커밋 직후 예전 파일에 속지 않게)
// - 백업 파일에서 같은 글을 다시 불러오면 기록을 지워요
import { useSyncExternalStore } from 'react'

const KEY = 'tombstones'
const KEEP_MS = 7 * 86400000
const mem = new Set()
const subs = new Set()
let ver = 0
const emit = () => { ver += 1; subs.forEach((f) => f()) }

function readStore() {
  try {
    const o = JSON.parse(localStorage.getItem(KEY) || '{}')
    const now = Date.now()
    let changed = false
    for (const [id, until] of Object.entries(o)) if (!(until > now)) { delete o[id]; changed = true }
    if (changed) writeStore(o)
    return o
  } catch (e) {
    return {}
  }
}
function writeStore(o) {
  try { localStorage.setItem(KEY, JSON.stringify(o)) } catch (e) { /* 무시 */ }
}

export function isTomb(id) {
  const k = String(id)
  return mem.has(k) || k in readStore()
}
export function addTomb(id) { mem.add(String(id)); emit() }
export function commitTomb(id) {
  const o = readStore()
  o[String(id)] = Date.now() + KEEP_MS
  writeStore(o)
  emit()
}
export function dropTomb(id) {
  const k = String(id)
  mem.delete(k)
  const o = readStore()
  if (k in o) { delete o[k]; writeStore(o) }
  emit()
}
export const clearTomb = dropTomb

// 다른 탭에서 기록이 바뀌면 다시 그려요
if (typeof window !== 'undefined') window.addEventListener('storage', (e) => { if (e.key === KEY) emit() })

export function useTombVersion() {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f) }, () => ver)
}
