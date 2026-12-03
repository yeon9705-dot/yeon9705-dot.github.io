// GitHub REST API 호출 도우미. 토큰은 인자로만 받고 어디에도 기록하지 않아요.
import { SITE } from '../config.js'

export const OWNER = SITE.githubId
export const PUBLIC_REPO = `${SITE.githubId}.github.io`
export const PRIVATE_REPO = `${SITE.githubId}-private-notes`
export const BRANCH = 'main'
const API = 'https://api.github.com'

export class GhError extends Error {
  constructor(status, message, extra = {}) {
    super(message || `GitHub 오류 (${status})`)
    this.status = status
    Object.assign(this, extra) // timeout: true | network: true
  }
}

// 제한 시간: 읽기 45초, 쓰기 30초 + 본문 크기에 비례(1MB당 20초). 시간 초과는 재시도하지 않아요.
export const READ_TIMEOUT = 45000
export function writeTimeout(bytes) {
  return 30000 + Math.round(((bytes || 0) / 1048576) * 20000)
}

// raw: true 면 파일 원문(문자열)을, 아니면 JSON을 돌려줘요. 204면 null.
export async function gh(path, { token, method = 'GET', body, raw = false } = {}) {
  const headers = {
    Accept: raw ? 'application/vnd.github.raw' : 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  }
  if (token) headers.Authorization = `Bearer ${token}`
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  const text = body === undefined ? undefined : JSON.stringify(body)
  const ms = method === 'GET' ? READ_TIMEOUT : writeTimeout(text?.length)
  let res
  try {
    res = await fetch(`${API}${path}`, { method, headers, body: text, cache: 'no-store', signal: AbortSignal.timeout(ms) })
    if (!res.ok) {
      let msg = ''
      try { msg = (await res.json()).message || '' } catch (e) { /* 본문 없음 */ }
      throw new GhError(res.status, msg)
    }
    if (res.status === 204) return null
    return await (raw ? res.text() : res.json())
  } catch (e) {
    if (e instanceof GhError) throw e
    if (e?.name === 'TimeoutError' || e?.name === 'AbortError') throw new GhError(0, `GitHub 응답이 ${Math.round(ms / 1000)}초 동안 없어서 멈췄어요`, { timeout: true })
    throw new GhError(0, '네트워크 오류로 GitHub에 연결하지 못했어요', { network: true })
  }
}

// UTF-8 문자열 ↔ base64
export function utf8ToB64(s) {
  const bytes = new TextEncoder().encode(s)
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(bin)
}
export function b64ToUtf8(b64) {
  const bin = atob(String(b64).replace(/\s/g, ''))
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new TextDecoder().decode(bytes)
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// 한 번에 n개씩만 동시에 실행
export async function limitAll(items, n, fn) {
  const out = new Array(items.length)
  let i = 0
  async function worker() {
    while (i < items.length) {
      const k = i++
      out[k] = await fn(items[k], k)
    }
  }
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, worker))
  return out
}
