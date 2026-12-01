// 논문 레이더 데이터 소스: 샘플 / 링크 공유(gviz, 키 없음) / API Key / OAuth
// 소스 설정과 API Key는 관리자 브라우저(localStorage)에만 두고 커밋하지 않아요.
import { parseCsv } from './papers.js'
import { gget, SCOPES, GoogleError } from './google.js'

const SRC_KEY = 'papers-source'
const API_KEY = 'papers-apikey'

export const MODES = [
  ['sample', '샘플'],
  ['gviz', '링크 공유 (키 없음)'],
  ['apikey', 'API Key'],
  ['oauth', 'OAuth (Google 로그인)'],
]

export const DEFAULT_SOURCE = { mode: 'sample', sheet: '', range: '', mapping: null, autoSync: false, visitorLive: false }

export function loadSource() {
  try { return { ...DEFAULT_SOURCE, ...JSON.parse(localStorage.getItem(SRC_KEY) || '{}') } } catch (e) { return { ...DEFAULT_SOURCE } }
}
export function saveSource(s) {
  try { localStorage.setItem(SRC_KEY, JSON.stringify(s)) } catch (e) { /* 무시 */ }
}
export function loadApiKey() {
  try { return localStorage.getItem(API_KEY) || '' } catch (e) { return '' }
}
export function saveApiKey(k) {
  try { k ? localStorage.setItem(API_KEY, k) : localStorage.removeItem(API_KEY) } catch (e) { /* 무시 */ }
}

// 시트 주소 또는 ID → { id, gid }
export function parseSheet(s) {
  const t = String(s || '').trim()
  const m = t.match(/\/spreadsheets\/d\/([\w-]{20,})/)
  const id = m ? m[1] : /^[\w-]{20,}$/.test(t) ? t : ''
  const g = t.match(/[#?&]gid=(\d+)/)
  return { id, gid: g ? g[1] : '0' }
}

export class SourceError extends Error {}

// 링크 공유 시트 (키 없음). 방문자 실시간 갱신에도 써요.
export async function fetchGviz(sheet) {
  const { id, gid } = parseSheet(sheet)
  if (!id) throw new SourceError('시트 주소에서 ID를 찾지 못했어요. 구글 시트 주소를 그대로 붙여 넣어 주세요.')
  let res
  try {
    res = await fetch(`https://docs.google.com/spreadsheets/d/${id}/gviz/tq?tqx=out:csv&headers=1&gid=${gid}`, { signal: AbortSignal.timeout(30000) })
  } catch (e) {
    throw new SourceError('시트를 읽지 못했어요. 시트가 「링크가 있는 모든 사용자: 뷰어」로 공유됐는지 확인해 주세요.')
  }
  const text = res.ok ? await res.text() : ''
  if (!res.ok || /^\s*</.test(text)) throw new SourceError('시트를 읽지 못했어요. 시트가 「링크가 있는 모든 사용자: 뷰어」로 공유됐는지 확인해 주세요.')
  return parseCsv(text)
}

function valuesUrl(id, range) {
  return `https://sheets.googleapis.com/v4/spreadsheets/${id}/values/${encodeURIComponent(range || 'A:Z')}?valueRenderOption=FORMATTED_VALUE`
}

async function fetchApiKey(sheet, range, key) {
  const { id } = parseSheet(sheet)
  if (!id) throw new SourceError('시트 주소에서 ID를 찾지 못했어요.')
  if (!key) throw new SourceError('API Key를 입력해 주세요.')
  let res
  try {
    res = await fetch(`${valuesUrl(id, range)}&key=${encodeURIComponent(key)}`, { signal: AbortSignal.timeout(30000) })
  } catch (e) {
    throw new SourceError('네트워크 오류로 시트를 읽지 못했어요.')
  }
  if (res.status === 400) throw new SourceError('범위가 올바르지 않아요. 예: 시트1!A:L (비우면 첫 시트 A:Z)')
  if (res.status === 403) throw new SourceError('API Key가 거부됐어요. 키의 웹사이트(리퍼러) 제한에 이 사이트 주소가 있고, API 제한이 Google Sheets API인지 확인해 주세요. 시트도 링크 공유가 필요해요.')
  if (res.status === 404) throw new SourceError('시트를 찾지 못했어요.')
  if (!res.ok) throw new SourceError(`시트를 읽지 못했어요. (HTTP ${res.status})`)
  return (await res.json()).values || []
}

async function fetchOAuth(sheet, range) {
  const { id } = parseSheet(sheet)
  if (!id) throw new SourceError('시트 주소에서 ID를 찾지 못했어요.')
  const j = await gget(SCOPES.sheets, valuesUrl(id, range))
  return j.values || []
}

// 소스 설정 → 2차원 배열 (첫 행 = 헤더)
export async function fetchRows(src) {
  if (src.mode === 'sample') return (await import('./papersSample.js')).SAMPLE_ROWS
  if (src.mode === 'gviz') return fetchGviz(src.sheet)
  if (src.mode === 'apikey') return fetchApiKey(src.sheet, src.range, loadApiKey())
  if (src.mode === 'oauth') return fetchOAuth(src.sheet, src.range)
  throw new SourceError('알 수 없는 소스예요.')
}

export { GoogleError }
