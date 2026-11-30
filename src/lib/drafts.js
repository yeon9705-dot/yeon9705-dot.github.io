// 임시저장: localStorage에 두고, 용량이 넘치면 IndexedDB(idb-keyval)에 둬요.
import { get, set, del } from 'idb-keyval'

const K = (key) => `draft:${key}`

export async function saveDraft(key, data) {
  const payload = { ...data, savedAt: Date.now() }
  try {
    localStorage.setItem(K(key), JSON.stringify(payload))
    try { await del(K(key)) } catch (e) { /* IndexedDB 없음 */ }
    return 'local'
  } catch (e) {
    try { localStorage.removeItem(K(key)) } catch (e2) { /* 무시 */ }
    await set(K(key), payload) // 용량 초과 → IndexedDB
    return 'idb'
  }
}

export async function loadDraft(key) {
  let a = null
  let b = null
  try { a = JSON.parse(localStorage.getItem(K(key)) || 'null') } catch (e) { a = null }
  try { b = (await get(K(key))) || null } catch (e) { b = null }
  if (a && b) return a.savedAt >= b.savedAt ? a : b
  return a || b
}

export async function clearDraft(key) {
  try { localStorage.removeItem(K(key)) } catch (e) { /* 무시 */ }
  try { await del(K(key)) } catch (e) { /* 무시 */ }
}
