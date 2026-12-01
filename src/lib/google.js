// Google 연결 (관리자 브라우저 전용). Google Identity Services Token Client, Client Secret 없음.
// 토큰은 메모리 + sessionStorage(탭을 닫으면 사라짐). 어디에도 커밋하지 않아요.
import { useSyncExternalStore } from 'react'
import { GOOGLE } from '../config.js'
import { onLogout } from './admin.js'

export const SCOPES = {
  calendar: 'https://www.googleapis.com/auth/calendar.readonly',
  sheets: 'https://www.googleapis.com/auth/spreadsheets.readonly',
}
const KEY = (scope) => `google-token:${scope}`

const mem = new Map() // scope -> { token, exp }
const subs = new Set()
const emit = () => subs.forEach((f) => f())
let ver = 0
const bump = () => { ver++; emit() }

function read(scope) {
  if (mem.has(scope)) return mem.get(scope)
  try {
    const raw = sessionStorage.getItem(KEY(scope))
    if (raw) { const t = JSON.parse(raw); mem.set(scope, t); return t }
  } catch (e) { /* 무시 */ }
  return null
}

// 상태: none(연결 안 함) | ok | expired
export function tokenState(scope) {
  const t = read(scope)
  if (!t) return { status: 'none' }
  if (Date.now() >= t.exp) return { status: 'expired' }
  return { status: 'ok', token: t.token }
}
export function useGoogle(scope) {
  useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f) }, () => ver)
  return tokenState(scope)
}

export function forget(scope) {
  mem.delete(scope)
  try { sessionStorage.removeItem(KEY(scope)) } catch (e) { /* 무시 */ }
  bump()
}
// 서버가 401을 주면 만료로 표시
export function markExpired(scope) {
  const t = read(scope)
  if (t) { const n = { ...t, exp: 0 }; mem.set(scope, n); try { sessionStorage.setItem(KEY(scope), JSON.stringify(n)) } catch (e) { /* 무시 */ } }
  bump()
}

let gisPromise = null
function loadGis() {
  if (window.google?.accounts?.oauth2) return Promise.resolve()
  if (gisPromise) return gisPromise
  gisPromise = new Promise((resolve, reject) => {
    const s = document.createElement('script')
    s.src = 'https://accounts.google.com/gsi/client'
    s.async = true
    s.onload = () => (window.google?.accounts?.oauth2 ? resolve() : reject(new GoogleError('script')))
    s.onerror = () => { gisPromise = null; reject(new GoogleError('script')) }
    document.head.appendChild(s)
  })
  return gisPromise
}

export class GoogleError extends Error {
  constructor(code, detail) {
    super(code)
    this.code = code
    this.detail = detail
  }
}

// 화면에 보여 줄 안내 문구
export function explainGoogle(e) {
  const c = e?.code || ''
  if (c === 'no-client') return 'Google Client ID가 설정되지 않았어요. src/config.js의 GOOGLE.clientId에 OAuth 클라이언트 ID(웹)를 넣어 주세요.'
  if (c === 'script') return 'Google 로그인 스크립트를 불러오지 못했어요. 네트워크나 광고 차단 확장 프로그램을 확인해 주세요.'
  if (c === 'popup_failed_to_open') return '팝업이 차단됐어요. 주소창 오른쪽의 팝업 차단 아이콘에서 이 사이트를 허용한 뒤 다시 눌러 주세요.'
  if (c === 'popup_closed') return 'Google 연결 창이 닫혔어요. 다시 눌러 연결해 주세요.'
  if (c === 'access_denied') return 'Google에서 권한을 허용하지 않았어요.'
  if (c === 'not-connected') return 'Google에 연결되지 않았어요. 「Google 연결」을 눌러 주세요.'
  if (c === 'expired') return 'Google 연결이 만료됐어요. 다시 연결해 주세요.'
  if (c === 'forbidden') return 'Google에서 접근을 거부했어요(403). 계정 권한이나 API 사용 설정을 확인해 주세요.'
  if (c === 'network') return '네트워크 오류로 Google에 연결하지 못했어요. 잠시 뒤 다시 시도해 주세요.'
  return `Google 연결 중 오류가 났어요. (${c || '알 수 없음'})`
}

// 팝업으로 토큰 받기. 반드시 클릭 처리기 안에서 바로 불러야 팝업이 막히지 않아요.
export async function connect(scope) {
  if (!GOOGLE.clientId) throw new GoogleError('no-client')
  await loadGis()
  return new Promise((resolve, reject) => {
    const client = window.google.accounts.oauth2.initTokenClient({
      client_id: GOOGLE.clientId,
      scope,
      callback: (r) => {
        if (r.error) return reject(new GoogleError(r.error, r.error_description))
        const t = { token: r.access_token, exp: Date.now() + (Number(r.expires_in) || 3600) * 1000 - 60000 }
        mem.set(scope, t)
        try { sessionStorage.setItem(KEY(scope), JSON.stringify(t)) } catch (e) { /* 메모리에는 있음 */ }
        bump()
        resolve(t.token)
      },
      error_callback: (err) => reject(new GoogleError(err?.type || 'unknown')),
    })
    client.requestAccessToken({ prompt: '' })
  })
}

// 연결 해제: Google에 토큰 폐기를 요청하고 이 브라우저에서도 지워요.
export function disconnect(scope) {
  const t = read(scope)
  if (t?.token) { try { window.google?.accounts?.oauth2?.revoke(t.token, () => {}) } catch (e) { /* 무시 */ } }
  forget(scope)
}

// 토큰으로 GET. 만료·401이면 GoogleError('expired')
export async function gget(scope, url) {
  const st = tokenState(scope)
  if (st.status === 'expired') throw new GoogleError('expired')
  if (st.status !== 'ok') throw new GoogleError('not-connected')
  let res
  try {
    res = await fetch(url, { headers: { Authorization: `Bearer ${st.token}` }, signal: AbortSignal.timeout(30000) })
  } catch (e) {
    throw new GoogleError('network')
  }
  if (res.status === 401) { markExpired(scope); throw new GoogleError('expired') }
  if (res.status === 403) throw new GoogleError('forbidden')
  if (!res.ok) throw new GoogleError(`HTTP ${res.status}`)
  return res.json()
}

// 관리자 로그아웃 때 Google 토큰도 지워요.
onLogout(() => { Object.values(SCOPES).forEach((s) => forget(s)) })
