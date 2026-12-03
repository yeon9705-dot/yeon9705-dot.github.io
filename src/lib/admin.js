// 관리자 로그인 상태.
// 토큰은 기본으로 sessionStorage(탭을 닫으면 사라짐), 「이 브라우저에 로그인 유지」를 고르면 localStorage에 둬요.
// /user 와 홈페이지 저장소의 permissions.push 를 확인해야 관리자예요. (실제 권한은 GitHub 토큰이 결정)
import { useSyncExternalStore } from 'react'
import { gh, GhError, OWNER, PUBLIC_REPO } from './github.js'
import { SITE } from '../config.js'

const KEY = 'gh-admin-token'
let state = { status: 'visitor', user: null, message: '' } // status: visitor | checking | admin
const subs = new Set()
const logoutHooks = new Set()
function set(next) {
  state = { ...state, ...next }
  subs.forEach((f) => f())
}

function readToken() {
  try {
    return sessionStorage.getItem(KEY) || localStorage.getItem(KEY) || ''
  } catch (e) {
    return ''
  }
}
function clearToken() {
  try { sessionStorage.removeItem(KEY) } catch (e) { /* 무시 */ }
  try { localStorage.removeItem(KEY) } catch (e) { /* 무시 */ }
}

export function getToken() {
  return state.status === 'admin' ? readToken() : ''
}
export const isAdmin = () => state.status === 'admin'

async function verify(token) {
  const user = await gh('/user', { token })
  const repo = await gh(`/repos/${OWNER}/${PUBLIC_REPO}`, { token })
  if (!repo.permissions?.push) throw new GhError(403, '이 토큰에는 홈페이지 저장소 쓰기 권한이 없어요.')
  return user
}

function explain(e) {
  if (e instanceof GhError && !e.network && !e.timeout) {
    if (e.status === 401) return '토큰이 올바르지 않거나 만료됐어요.'
    if (e.status === 403) return e.message.includes('권한') ? e.message : '토큰 권한이 부족해요. Contents 읽기·쓰기를 확인해 주세요.'
    if (e.status === 404) return '토큰으로 홈페이지 저장소를 찾을 수 없어요. 저장소 선택을 확인해 주세요.'
    return `GitHub 오류 (${e.status})`
  }
  return '네트워크 오류로 확인하지 못했어요. 잠시 뒤 다시 시도해 주세요.'
}

// 로그인 창에서 호출
export async function login(token, remember) {
  token = String(token || '').trim()
  if (!token) return { ok: false, message: '토큰을 입력해 주세요.' }
  set({ status: 'checking', message: '' })
  try {
    const user = await verify(token)
    clearToken()
    try { (remember ? localStorage : sessionStorage).setItem(KEY, token) } catch (e) { /* 저장 못 해도 이번 화면은 관리자 */ }
    set({ status: 'admin', user: { login: user.login }, message: '' })
    return { ok: true }
  } catch (e) {
    set({ status: 'visitor', user: null, message: '' })
    return { ok: false, message: explain(e) }
  }
}

// ── 「GitHub로 로그인」 (GitHub 기기 로그인, 중계 Worker auth-worker/) ──
// 1) Worker가 GitHub에서 코드를 받아 줘요 → 화면에 코드를 보여 주고 사용자는 GitHub 창에 입력
// 2) 끝날 때까지 몇 초마다 Worker에 물어요. 허용된 계정이면 Worker가 토큰을 돌려줘요 → 기존 확인(login)으로
// Client Secret이 필요 없고, Worker는 토큰을 저장하지 않아요.
export const oauthEnabled = () => !!SITE.authWorker
const workerUrl = (path) => `${SITE.authWorker.replace(/\/$/, '')}${path}`
async function callWorker(path, body) {
  const r = await fetch(workerUrl(path), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}), signal: AbortSignal.timeout(20000) })
  const j = await r.json().catch(() => ({}))
  if (!r.ok && !j.error) j.error = `http_${r.status}`
  return j
}
const DEVICE_ERRORS = {
  access_denied: 'GitHub에서 로그인을 취소했어요.',
  expired_token: '코드 입력 시간이 지났어요. 다시 시도해 주세요.',
  account: '이 사이트의 관리자 계정이 아니에요.',
  device_flow_disabled: 'GitHub App 설정에서 「Enable Device Flow」가 꺼져 있어요.',
  origin: '이 주소에서는 GitHub 로그인을 쓸 수 없어요.',
}
const deviceError = (e) => DEVICE_ERRORS[e] || `GitHub 로그인에 실패했어요. (${e})`

// → { ok, user_code, verification_uri, device_code, interval, expires_in } | { ok: false, message }
export async function startDeviceLogin() {
  try {
    const d = await callWorker('/device/start')
    if (d.error || !d.user_code) return { ok: false, message: deviceError(d.error || 'start') }
    return { ok: true, ...d }
  } catch (e) {
    return { ok: false, message: '로그인 서버에 연결하지 못했어요. 잠시 뒤 다시 시도해 주세요.' }
  }
}

// 사용자가 GitHub에서 승인할 때까지 기다려요. signal로 멈출 수 있어요.
export async function waitDeviceLogin(d, remember, signal) {
  let wait = Math.max(5, d.interval || 5) * 1000
  const until = Date.now() + (d.expires_in || 900) * 1000
  while (Date.now() < until) {
    await new Promise((res) => setTimeout(res, wait))
    if (signal?.aborted) return { ok: false, cancelled: true }
    let r
    try { r = await callWorker('/device/poll', { device_code: d.device_code }) } catch (e) { continue } // 잠깐 끊겨도 계속
    if (signal?.aborted) return { ok: false, cancelled: true }
    if (r.pending) { if (r.interval) wait = Math.max(wait, r.interval * 1000 + 1000); continue }
    if (r.token) return login(r.token, remember)
    return { ok: false, message: deviceError(r.error || 'failed') }
  }
  return { ok: false, message: DEVICE_ERRORS.expired_token }
}

// 사이트를 열 때 저장된 토큰이 있으면 다시 확인
export async function restore() {
  const token = readToken()
  if (!token) return
  set({ status: 'checking' })
  try {
    const user = await verify(token)
    set({ status: 'admin', user: { login: user.login }, message: '' })
  } catch (e) {
    if (e instanceof GhError && [401, 403, 404].includes(e.status)) clearToken() // 권한 문제면 토큰 삭제
    // 네트워크 오류면 토큰은 남기고 방문자 화면
    set({ status: 'visitor', user: null, message: explain(e) })
  }
}

// 로그아웃 때 메모리의 비공개 데이터를 지우는 함수들을 등록해요.
export function onLogout(fn) {
  logoutHooks.add(fn)
  return () => logoutHooks.delete(fn)
}
export function logout() {
  clearToken()
  logoutHooks.forEach((f) => { try { f() } catch (e) { /* 무시 */ } })
  set({ status: 'visitor', user: null, message: '' })
}

export function useAdmin() {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f) }, () => state)
}
