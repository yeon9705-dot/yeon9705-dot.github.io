// 일정 날짜 계산 (홈 캘린더 카드와 3단계 캘린더가 같이 써요)

export const EVENT_TYPES = {
  seminar: { label: '세미나', color: '#3182f6' },
  deadline: { label: '마감', color: '#f04452' },
  conference: { label: '학회', color: '#8b5cf6' },
  milestone: { label: '마일스톤', color: '#00b386' },
  other: { label: '기타', color: '#8b95a1' },
}
// 관리자 브라우저에서만 보이는 구글 캘린더 일정 (일정 추가 분류에는 없음)
export const GOOGLE_TYPE = { label: '내 Google 일정', color: '#0ea5a4' }
export const typeOf = (t) => (t === 'google' ? GOOGLE_TYPE : EVENT_TYPES[t] || EVENT_TYPES.other)

// 'YYYY-MM-DD'를 그 지역 날짜 자정으로
export function parseDay(s) {
  const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/)
  return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null
}
export function today() {
  const n = new Date()
  return new Date(n.getFullYear(), n.getMonth(), n.getDate())
}
export const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
export const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
const DAY = 86400000

// 그날에 걸친 일정 (endDate가 있으면 기간 일정)
export function eventsOn(items, day) {
  return items.filter((e) => {
    const s = parseDay(e.date)
    if (!s) return false
    const end = parseDay(e.endDate) || s
    return s <= day && day <= end
  })
}

// 오늘부터 days일 안에 시작하는 일정 (이미 진행 중인 기간 일정 포함)
export function upcoming(items, days = 60, limit = 5) {
  const t = today()
  const last = addDays(t, days)
  return items
    .map((e) => ({ e, s: parseDay(e.date), end: parseDay(e.endDate) || parseDay(e.date) }))
    .filter((x) => x.s && x.end >= t && x.s <= last)
    .sort((a, b) => a.s - b.s)
    .slice(0, limit)
    .map((x) => x.e)
}

export function dday(dateStr) {
  const d = parseDay(dateStr)
  if (!d) return ''
  const n = Math.round((d - today()) / DAY)
  return n === 0 ? 'D-Day' : n > 0 ? `D-${n}` : '진행 중'
}

// 이번 주 월~일
export function thisWeek() {
  const t = today()
  const mon = addDays(t, -((t.getDay() + 6) % 7))
  return Array.from({ length: 7 }, (_, i) => addDays(mon, i))
}
