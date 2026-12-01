// 구글 캘린더 (관리자 본인 브라우저 전용, calendar.readonly). 받은 일정은 메모리에만 두고 커밋하지 않아요.
import { gget, SCOPES } from './google.js'
import { onLogout } from './admin.js'

const pad = (n) => String(n).padStart(2, '0')
const day = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

// Google 일정 → 사이트 일정 형식 { id, title, date, endDate?, type: 'google', url, google: true }
export function toEvent(g) {
  let s
  let e
  if (g.start?.date) { // 종일 일정: end.date는 다음 날(포함 안 함)
    s = g.start.date
    const end = new Date(`${g.end?.date || g.start.date}T00:00:00`)
    end.setDate(end.getDate() - 1)
    e = day(end)
  } else {
    s = day(new Date(g.start?.dateTime))
    e = g.end?.dateTime ? day(new Date(new Date(g.end.dateTime).getTime() - 1)) : s
  }
  const ev = { id: `g:${g.id}`, title: g.summary || '(제목 없음)', date: s, type: 'google', google: true, url: g.htmlLink || '' }
  if (e > s) ev.endDate = e
  if (g.start?.dateTime) ev.time = new Date(g.start.dateTime).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })
  return ev
}

const cache = new Map() // 'from~to' -> events
export function clearGcal() { cache.clear() }
onLogout(clearGcal) // 로그아웃하면 받아 둔 일정도 메모리에서 지워요

export async function fetchRange(from, to) {
  const key = `${day(from)}~${day(to)}`
  if (cache.has(key)) return cache.get(key)
  const p = new URLSearchParams({
    timeMin: from.toISOString(),
    timeMax: to.toISOString(),
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: '250',
  })
  const j = await gget(SCOPES.calendar, `https://www.googleapis.com/calendar/v3/calendars/primary/events?${p}`)
  const list = (j.items || []).filter((g) => g.status !== 'cancelled').map(toEvent)
  cache.set(key, list)
  return list
}
