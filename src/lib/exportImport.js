// 백업: JSON(완전 보존)·Markdown 내보내기/불러오기
import TurndownService from 'turndown'
import { gfm } from 'turndown-plugin-gfm'
import { marked } from 'marked'
import DOMPurify from 'dompurify'

export function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
const safeName = (s) => String(s || '제목 없음').replace(/[\\/:*?"<>|]+/g, '_').slice(0, 80)

export function exportJson(post) {
  download(`${safeName(post.title)}.json`, JSON.stringify({ format: 'nurungji-post', version: 1, post }, null, 2), 'application/json')
}

export function parseJson(text) {
  const o = JSON.parse(text)
  const p = o && o.format === 'nurungji-post' ? o.post : o
  if (!p || typeof p.html !== 'string') throw new Error('누룽지 노트 글 백업 파일이 아니에요.')
  return p
}

function turndown() {
  const t = new TurndownService({ headingStyle: 'atx', codeBlockStyle: 'fenced', hr: '---', bulletListMarker: '-' })
  t.use(gfm)
  return t
}
export function toMarkdown(post) {
  // 에디터의 표 셀은 <p>로 감싸져 있어 Markdown 표가 깨져요 → 셀 안 문단을 <br>로 풀어요.
  const doc = new DOMParser().parseFromString(`<body>${post.html || ''}</body>`, 'text/html')
  doc.querySelectorAll('th, td').forEach((cell) => {
    const ps = [...cell.children].filter((c) => c.tagName === 'P')
    if (ps.length && ps.length === cell.children.length) cell.innerHTML = ps.map((p) => p.innerHTML).join('<br>')
  })
  return `# ${post.title || ''}\n\n${turndown().turndown(doc.body.innerHTML)}\n`
}
export function exportMarkdown(post) {
  download(`${safeName(post.title)}.md`, toMarkdown(post), 'text/markdown')
}

// → { title, html }. 첫 줄이 `# 제목`이면 제목으로 써요.
export function parseMarkdown(md) {
  let title = ''
  const m = md.match(/^#\s+(.+)\n/)
  if (m) {
    title = m[1].trim()
    md = md.slice(m[0].length)
  }
  const html = DOMPurify.sanitize(marked.parse(md, { gfm: true }), { FORBID_TAGS: ['style', 'script'] })
  return { title, html }
}

export function readFile(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result)
    r.onerror = () => reject(new Error('파일을 읽지 못했어요.'))
    r.readAsText(file)
  })
}
export function readDataUrl(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result)
    r.onerror = () => reject(new Error('사진을 읽지 못했어요.'))
    r.readAsDataURL(file)
  })
}
