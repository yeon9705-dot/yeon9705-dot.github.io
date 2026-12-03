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

// ── 「GitHub로 로그인」 (중계 Worker, auth-worker/) ──
// 1) 브라우저가 nonce를 만들어 sessionStorage에 두고, 그 SHA-256만 Worker에 보내요.
// 2) Worker가 GitHub 로그인 → 토큰 교환 → 계정 확인 뒤 <사이트>/#gh_token=…&gh_n=… 로 돌려보내요.
// 3) 사이트는 열리자마자 주소창에서 #… 를 지우고, gh_n이 내 nonce의 해시와 같을 때만 토큰을 받아요.
const OAUTH_KEY = 'gh-login'
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const sha = async (s) => b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))
export const oauthEnabled = () => !!SITE.authWorker

export async function startOAuth(remember) {
  const nonce = b64url(crypto.getRandomValues(new Uint8Array(32)))
  sessionStorage.setItem(OAUTH_KEY, JSON.stringify({ nonce, remember: !!remember, back: location.pathname + location.search }))
  const q = new URLSearchParams({ redirect: `${location.origin}/`, n: await sha(nonce) })
  location.assign(`${SITE.authWorker.replace(/\/$/, '')}/login?${q}`)
}

const OAUTH_ERRORS = {
  denied: 'GitHub 로그인을 취소했어요.',
  account: '이 사이트의 관리자 계정이 아니에요.',
  exchange: 'GitHub에서 로그인을 마치지 못했어요. 다시 시도해 주세요.',
  nocode: 'GitHub에서 로그인을 마치지 못했어요. 다시 시도해 주세요.',
}

// 사이트를 열 때 맨 먼저 불러요. 로그인에서 돌아온 게 아니면 null.
// 주소창 정리는 바로(동기), 확인은 뒤에서 → { done: Promise<{ ok, message }> }
export function finishOAuth() {
  const h = location.hash
  if (!/^#gh_(token|error)=/.test(h)) return null
  const p = new URLSearchParams(h.slice(1))
  let saved = null
  try { saved = JSON.parse(sessionStorage.getItem(OAUTH_KEY) || 'null') } catch (e) { saved = null }
  try { sessionStorage.removeItem(OAUTH_KEY) } catch (e) { /* 무시 */ }
  // 토큰이 기록에 남지 않게 주소를 바로 바꿔요
  history.replaceState(null, '', saved?.back && saved.back.startsWith('/') ? saved.back : '/')
  const done = (async () => {
    if (p.get('gh_error')) return { ok: false, message: OAUTH_ERRORS[p.get('gh_error')] || 'GitHub 로그인에 실패했어요.' }
    if (!saved?.nonce || p.get('gh_n') !== (await sha(saved.nonce))) return { ok: false, message: '이 브라우저에서 시작한 로그인이 아니라서 받지 않았어요. 다시 로그인해 주세요.' }
    return login(p.get('gh_token'), saved.remember)
  })()
  return { done }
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
