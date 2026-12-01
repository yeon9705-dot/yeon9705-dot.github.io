// 연구 일지 정렬과 썸네일 (홈과 목록이 같은 함수를 써요)

// 방문자에게 보일 글: 초안·비공개 제외
export function visiblePosts(posts) {
  return (Array.isArray(posts) ? posts : []).filter((p) => !p.draft && p.isPublic !== false)
}

// 목록·홈·이전/다음 글에 쓸 글: 관리자는 비공개(🔒)도 포함, 방문자는 공개만
export function listPosts(posts, admin) {
  if (!admin) return visiblePosts(posts)
  return (Array.isArray(posts) ? posts : []).filter((p) => !p.draft)
}

const NOTE = '연구 노트'
const dateCode = (title) => {
  const m = String(title || '').match(/^\s*(\d{6})/)
  return m ? m[1] : ''
}
const byCreated = (a, b) => (Date.parse(b.createdAt || 0) || 0) - (Date.parse(a.createdAt || 0) || 0)

// 작성일 최신순으로 자리를 정한 뒤, 「연구 노트」 글들은 자기들 자리끼리만
// 제목 앞 날짜 코드(261127 > 261125)의 자연 정렬 내림차순으로 다시 채워요.
export function sortPosts(posts) {
  const list = [...posts].sort(byCreated)
  const slots = []
  const notes = []
  list.forEach((p, i) => {
    if (p.category === NOTE) {
      slots.push(i)
      notes.push(p)
    }
  })
  notes.sort((a, b) => dateCode(b.title).localeCompare(dateCode(a.title), undefined, { numeric: true }) || byCreated(a, b))
  slots.forEach((s, k) => {
    list[s] = notes[k]
  })
  return list
}

// 본문 첫 사진 주소
export function thumbnail(html) {
  const m = String(html || '').match(/<img[^>]+src="([^"]+)"/i)
  return m ? m[1] : null
}

// 본문 글자만 (script·style 내용과 태그 제거)
export function plainText(html) {
  return String(html || '')
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

// 본문 요약
export function excerpt(html, n = 90) {
  const t = plainText(html)
  return t.length > n ? `${t.slice(0, n)}…` : t
}

export function formatDate(d) {
  const t = new Date(d)
  if (Number.isNaN(t.getTime())) return ''
  return `${t.getFullYear()}.${String(t.getMonth() + 1).padStart(2, '0')}.${String(t.getDate()).padStart(2, '0')}`
}
