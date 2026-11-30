// 공개 데이터(/data/<name>.json)를 읽어 여러 화면이 같이 써요.
// 관리자가 저장한 최신본은 배포가 따라잡을 때까지 localStorage(site-data-pending:<name>)에 두고,
// 배포본의 updatedAt이 같거나 더 새로우면 자동으로 지워요.
import { useEffect, useSyncExternalStore } from 'react'

const state = new Map() // name -> { status: 'loading' | 'ok' | 'error', data }
const listeners = new Set()
const started = new Set()

function emit() {
  listeners.forEach((l) => l())
}
function subscribe(l) {
  listeners.add(l)
  return () => listeners.delete(l)
}

const PENDING = (name) => `site-data-pending:${name}`
function readPending(name) {
  try {
    const raw = localStorage.getItem(PENDING(name))
    return raw ? JSON.parse(raw) : null
  } catch (e) {
    return null
  }
}
function clearPending(name) {
  try { localStorage.removeItem(PENDING(name)) } catch (e) { /* 무시 */ }
}
const time = (d) => {
  const t = Date.parse(d?.updatedAt || '')
  return Number.isNaN(t) ? 0 : t
}

// 관리자가 저장한 직후 호출해요 (4단계에서 사용)
export function setPendingSiteData(name, data) {
  try { localStorage.setItem(PENDING(name), JSON.stringify(data)) } catch (e) { /* 용량 초과 등은 무시 */ }
  state.set(name, { status: 'ok', data })
  emit()
}

export async function loadSiteData(name, force = false) {
  if (started.has(name) && !force) return
  started.add(name)
  if (!state.has(name)) state.set(name, { status: 'loading', data: null })
  emit()
  try {
    const res = await fetch(`/data/${name}.json`, { cache: 'no-cache' })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const remote = await res.json()
    const pending = readPending(name)
    let data = remote
    if (pending) {
      if (time(pending) > time(remote)) data = pending
      else clearPending(name)
    }
    state.set(name, { status: 'ok', data })
  } catch (e) {
    const pending = readPending(name)
    state.set(name, pending ? { status: 'ok', data: pending } : { status: 'error', data: null })
    started.delete(name) // 다음에 다시 시도할 수 있게
  }
  emit()
}

const LOADING = { status: 'loading', data: null }
export function useSiteData(name) {
  useEffect(() => {
    loadSiteData(name)
  }, [name])
  return useSyncExternalStore(subscribe, () => state.get(name) || LOADING)
}
