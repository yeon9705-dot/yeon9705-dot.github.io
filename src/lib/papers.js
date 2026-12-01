// 논문 레이더: 시트 행 → 논문 목록 (헤더 인식, 날짜 해석, 분야 분류, 정렬, 공개용 변환)
import { FIELD_FILTERS, IMPORTANT, PUBLIC_FIELDS } from '../papersConfig.js'

// 시트의 열 이름 후보 (한/영). 띄어쓰기·기호는 무시하고 비교해요.
export const FIELDS = [
  { key: 'date', label: '기록일', names: ['기록일', '기록날짜', '날짜', '추가일', '등록일', '읽은날', 'date', 'recorded', 'dateadded', 'added', 'timestamp', '타임스탬프'] },
  { key: 'title', label: '제목', names: ['제목', '논문제목', '논문명', 'title', 'papertitle'] },
  { key: 'authors', label: '저자', names: ['저자', '저자들', 'author', 'authors'] },
  { key: 'venue', label: '저널/학회', names: ['저널학회', '저널', '학회', '게재처', '출처', 'venue', 'journal', 'conference', 'source', 'publication'] },
  { key: 'year', label: '발행연도', names: ['발행연도', '출판연도', '연도', '발행년도', 'year', 'pubyear', 'publicationyear'] },
  { key: 'keywords', label: '키워드', names: ['키워드', '태그', 'keywords', 'keyword', 'tags'] },
  { key: 'summary', label: '한줄요약', names: ['한줄요약', '요약', 'summary', 'tldr', 'oneliner'] },
  { key: 'link', label: '링크', names: ['링크', '주소', 'url', 'link', 'doi'] },
  { key: 'importance', label: '중요도', names: ['중요도', '중요', '별점', 'importance', 'priority', 'rating'] },
  { key: 'status', label: '읽음상태', names: ['읽음상태', '읽음', '상태', 'readstatus', 'status', 'read'] },
  { key: 'comment', label: '코멘트', names: ['코멘트', '메모', '의견', 'comment', 'comments', 'note', 'notes', 'memo'] },
  { key: 'visibility', label: '공개 여부', names: ['공개여부', '공개', '비공개', 'visibility', 'private', 'public'] },
]
const norm = (s) => String(s || '').toLowerCase().replace(/[\s\-_/·.,()[\]:]/g, '')

// 헤더 자동 인식 → { field: 열 번호 }. 같은 열을 두 칸에 쓰지 않아요.
export function detectMapping(headers) {
  const h = headers.map(norm)
  const map = {}
  const used = new Set()
  // 1) 이름이 정확히 같은 것, 2) 열 이름에 후보가 들어 있는 것 순서
  for (const exact of [true, false]) {
    for (const f of FIELDS) {
      if (map[f.key] !== undefined) continue
      const i = h.findIndex((x, j) => !used.has(j) && x && f.names.some((n) => (exact ? x === n : n.length >= 2 && x.includes(n))))
      if (i >= 0) { map[f.key] = i; used.add(i) }
    }
  }
  return map
}

// 수동 매핑은 열 이름으로 저장해요(열 순서가 바뀌어도 맞게). 이름 → 번호
export function resolveMapping(headers, manual) {
  const auto = detectMapping(headers)
  if (!manual) return auto
  const out = { ...auto }
  for (const [k, name] of Object.entries(manual)) {
    if (name === '') { delete out[k]; continue }
    const i = headers.findIndex((x) => String(x).trim() === name)
    if (i >= 0) out[k] = i
  }
  return out
}

// ---------- 날짜 ----------
const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 }
function ymd(y, m, d) {
  if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31 && y >= 1900 && y <= 2200)) return null
  const t = new Date(Date.UTC(y, m - 1, d))
  if (t.getUTCDate() !== d) return null
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}
// 여러 형식 → 'YYYY-MM-DD' (못 읽으면 null)
export function parseDate(v) {
  const s = String(v ?? '').trim()
  if (!s) return null
  let m
  if ((m = s.match(/^Date\((\d{4}),\s*(\d{1,2}),\s*(\d{1,2})/))) return ymd(+m[1], +m[2] + 1, +m[3]) // 구글 시트 JSON
  if (/^\d{5}(\.\d+)?$/.test(s)) { // 시트·엑셀 날짜 일련번호
    const n = Math.floor(+s)
    if (n > 20000 && n < 80000) { const d = new Date(Date.UTC(1899, 11, 30) + n * 86400000); return ymd(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()) }
  }
  if ((m = s.match(/^(\d{4})(\d{2})(\d{2})$/))) return ymd(+m[1], +m[2], +m[3]) // 20261130
  if ((m = s.match(/^(\d{2})(\d{2})(\d{2})$/))) return ymd(2000 + +m[1], +m[2], +m[3]) // 261130
  if ((m = s.match(/^(\d{4})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})/))) return ymd(+m[1], +m[2], +m[3]) // 2026-11-30, 2026. 11. 30., 2026년 11월 30일
  if ((m = s.match(/^(\d{2})\s*[-./]\s*(\d{1,2})\s*[-./]\s*(\d{1,2})$/))) return ymd(2000 + +m[1], +m[2], +m[3]) // 26.11.30
  if ((m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/))) return ymd(+m[3], +m[1], +m[2]) // 11/30/2026 (미국식)
  if ((m = s.match(/^(\d{1,2})[.-](\d{1,2})[.-](\d{4})/))) return ymd(+m[3], +m[2], +m[1]) // 30.11.2026 (유럽식)
  const mon = (w) => MON[w.toLowerCase().slice(0, 4)] || MON[w.toLowerCase().slice(0, 3)]
  if ((m = s.match(/^([a-z]{3,9})\.?\s+(\d{1,2})(st|nd|rd|th)?,?\s+(\d{4})/i)) && mon(m[1])) return ymd(+m[4], mon(m[1]), +m[2]) // Nov 30, 2026
  if ((m = s.match(/^(\d{1,2})\s+([a-z]{3,9})\.?,?\s+(\d{4})/i)) && mon(m[2])) return ymd(+m[3], mon(m[2]), +m[1]) // 30 Nov 2026
  return null
}

// ---------- CSV ----------
export function parseCsv(text) {
  const rows = []
  let row = []
  let cell = ''
  let q = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++ } else if (c === '"') q = false
      else cell += c
    } else if (c === '"') q = true
    else if (c === ',') { row.push(cell); cell = '' } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      row.push(cell); rows.push(row); row = []; cell = ''
    } else cell += c
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row) }
  return rows
}

// ---------- 행 → 논문 ----------
const PRIVATE_WORD = /^(비공개|private)$/i
const NO_WORD = /^(x|n|no|false|0|아니오|아니요|비공개|private)$/i
const YES_WORD = /^(o|y|yes|true|1|✓|✔|v|예|네|비공개|private)$/i

function isPrivateRow(cells, map, headers) {
  if (cells.some((c) => PRIVATE_WORD.test(String(c).trim()))) return true
  const vi = map.visibility
  if (vi === undefined) return false
  const v = String(cells[vi] ?? '').trim()
  if (!v) return false
  const h = norm(headers[vi])
  return h === '비공개' || h === 'private' ? YES_WORD.test(v) : NO_WORD.test(v)
}

export function isImportant(v) {
  const s = String(v ?? '').trim()
  if (!s) return false
  if (/^\d+(\.\d+)?$/.test(s)) return +s >= IMPORTANT.minNumber
  const stars = (s.match(/[★⭐]/gu) || []).length
  if (stars) return stars >= IMPORTANT.minStars
  return IMPORTANT.words.test(s)
}

export function normalizeLink(v) {
  const s = String(v ?? '').trim()
  if (/^https?:\/\/\S+$/i.test(s)) return s
  const doi = s.replace(/^doi:\s*/i, '')
  if (/^10\.\d{4,9}\/\S+$/.test(doi)) return `https://doi.org/${doi}`
  return ''
}

const FREQ = /(\d+(?:\.\d+)?)\s*(ghz|mhz|thz|khz)\b/gi
const SCALE = { khz: 1e-6, mhz: 1e-3, ghz: 1, thz: 1e3 }
// 글자에서 분야 필터 값을 찾아요 → { band: [...], method: [...] }
export function classify(text) {
  const t = String(text || '')
  const freqs = [...t.matchAll(FREQ)].map((m) => +m[1] * SCALE[m[2].toLowerCase()])
  const out = {}
  for (const f of FIELD_FILTERS) {
    out[f.key] = f.options
      .filter((o) => (o.words && o.words.test(t)) || (o.ghz && freqs.some((g) => g >= o.ghz[0] && g < o.ghz[1])))
      .map((o) => o.label)
  }
  return out
}

const splitList = (s) => String(s || '').split(/[,;，、|]/).map((x) => x.trim()).filter(Boolean)

// rows: 첫 행이 헤더인 2차원 배열 → { headers, mapping, papers(비공개 행 포함, 관리자용) }
export function toPapers(rows, manual) {
  const headers = (rows[0] || []).map((x) => String(x ?? '').trim())
  const map = resolveMapping(headers, manual)
  const get = (cells, k) => (map[k] === undefined ? '' : String(cells[map[k]] ?? '').trim())
  const papers = []
  rows.slice(1).forEach((cells, i) => {
    if (!cells.some((c) => String(c ?? '').trim())) return // 빈 행
    const title = get(cells, 'title')
    if (!title) return
    const keywords = splitList(get(cells, 'keywords'))
    const p = {
      row: i + 2, // 시트의 행 번호
      date: parseDate(get(cells, 'date')),
      rawDate: get(cells, 'date'),
      title,
      authors: get(cells, 'authors'),
      venue: get(cells, 'venue'),
      year: (get(cells, 'year').match(/\d{4}/) || [''])[0],
      keywords,
      summary: get(cells, 'summary'),
      link: normalizeLink(get(cells, 'link')),
      importance: get(cells, 'importance'),
      status: get(cells, 'status'),
      comment: get(cells, 'comment'),
      private: isPrivateRow(cells, map, headers),
    }
    Object.assign(p, classify(`${title} ${keywords.join(' ')} ${p.summary} ${p.venue}`))
    p.important = isImportant(p.importance)
    papers.push(p)
  })
  return { headers, mapping: map, papers }
}

// 방문자용: 비공개 행을 빼고 허용 열 + 분야 필터 열만 남겨요. papers.json에도 이것만 저장해요.
export function toPublic(papers) {
  return papers
    .filter((p) => !p.private)
    .map((p) => {
      const o = { row: p.row }
      for (const k of PUBLIC_FIELDS) if (p[k]) o[k] = p[k]
      for (const f of FIELD_FILTERS) if (p[f.key]?.length) o[f.key] = p[f.key]
      return o
    })
}

// 기록일 최신순. 같은 날짜면 시트에서 아래 행이 위, 날짜 없는 행은 맨 아래.
// 오래된순은 날짜 있는 행만 뒤집고, 날짜 없는 행은 여전히 맨 아래.
export function sortPapers(papers, oldest = false) {
  const dated = papers.filter((p) => p.date).sort((a, b) => (a.date === b.date ? b.row - a.row : a.date < b.date ? 1 : -1))
  const undated = papers.filter((p) => !p.date).sort((a, b) => b.row - a.row)
  return [...(oldest ? dated.reverse() : dated), ...undated]
}

// 날짜별 묶음 (정렬된 목록 → [{ date, items }])
export function groupByDate(sorted) {
  const out = []
  for (const p of sorted) {
    const d = p.date || ''
    if (!out.length || out[out.length - 1].date !== d) out.push({ date: d, items: [] })
    out[out.length - 1].items.push(p)
  }
  return out
}

// 홈 위젯: 가장 최근 기록일의 논문 3편까지
export function latestDay(papers, n = 3) {
  const s = sortPapers(papers)
  if (!s.length || !s[0].date) return []
  return s.filter((p) => p.date === s[0].date).slice(0, n)
}

// 검색: 공백으로 나눈 단어가 모두 있어야 해요(AND)
export function matchPaper(p, q) {
  const words = String(q || '').toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return true
  const tags = FIELD_FILTERS.flatMap((f) => p[f.key] || [])
  const hay = [p.title, p.authors, p.venue, p.year, p.summary, (p.keywords || []).join(' '), tags.join(' '), p.comment].join(' ').toLowerCase()
  return words.every((w) => hay.includes(w))
}
