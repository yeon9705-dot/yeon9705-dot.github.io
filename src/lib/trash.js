// 휴지통 보관 기간 계산 (달력 날짜 기준)
// 삭제한 날 D → D+30일까지 보관(그날은 「오늘 만료」), D+31일부터 자동 영구 삭제 대상.
export const TRASH_DAYS = 30

const DAY = 86400000
const dayStart = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()

// 남은 날 수. deletedAt이 없거나 잘못됐으면 null (자동 삭제하지 않음)
export function daysLeft(deletedAt, now = new Date()) {
  if (!deletedAt) return null
  const t = new Date(deletedAt)
  if (Number.isNaN(t.getTime())) return null
  return Math.round((dayStart(t) + TRASH_DAYS * DAY - dayStart(now)) / DAY)
}

export const isExpired = (post, now = new Date()) => {
  const n = daysLeft(post?.deletedAt, now)
  return n !== null && n < 0
}

// 배지: { text, level: 'normal' | 'warn' | 'danger' | 'unknown' }
export function leftBadge(deletedAt, now = new Date()) {
  const n = daysLeft(deletedAt, now)
  if (n === null) return { text: '삭제일 알 수 없음', level: 'unknown' }
  if (n <= 0) return { text: '오늘 만료', level: 'danger' }
  return { text: `${n}일 후 영구 삭제`, level: n <= 1 ? 'danger' : n <= 3 ? 'warn' : 'normal' }
}
