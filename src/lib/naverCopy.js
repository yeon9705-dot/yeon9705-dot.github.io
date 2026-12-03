// 네이버 블로그용 복사 (관리자): 글 본문을 네이버 글쓰기 화면에 붙여 넣기 좋게 바꿔 리치 텍스트로 복사해요.
// - 서식: 사이트 CSS 대신 태그마다 정한 인라인 스타일(밝은 배경 기준)을 넣어요. 글에 이미 있는 style(정렬·글자색 등)은 그대로
// - 수식: 화면에 그려진 KaTeX를 글꼴째 3배 해상도 PNG로 (흰 배경, 검은 글자 — 다크 모드여도 같아요)
// - 사진: 사이트 주소(/journal/images/…)는 실제 사이트의 전체 주소로
// - id·class·data-* 같은 사이트 전용 속성은 지워요
// - 네이버는 붙여 넣은 data: 그림을 버려요. 그래서 수식 그림(과 허락하면 비공개 글의 사진)을
//   공개 저장소 public/naver/<내용 해시>.png 로 올리고 그 전체 주소(raw.githubusercontent.com, 커밋 즉시 열림)를 넣어요
import { SITE } from '../config.js'
import { OWNER, PUBLIC_REPO, BRANCH } from './github.js'

const SITE_ORIGIN = `https://${SITE.githubId}.github.io`
const TEXT = '#191f28'
const LINE = '#d1d6db'
const SOFT = '#f2f4f6'
const MONO = "Consolas, 'D2Coding', monospace"

const BASE = {
  P: 'margin:0 0 12px; line-height:1.8;',
  H2: 'font-size:19pt; font-weight:700; margin:28px 0 12px; line-height:1.4;',
  H3: 'font-size:15pt; font-weight:700; margin:24px 0 10px; line-height:1.4;',
  H4: 'font-size:13pt; font-weight:700; margin:20px 0 8px; line-height:1.4;',
  UL: 'margin:0 0 12px; padding-left:24px;',
  OL: 'margin:0 0 12px; padding-left:24px;',
  LI: 'margin:2px 0; line-height:1.8;',
  BLOCKQUOTE: `margin:0 0 12px; padding:4px 0 4px 14px; border-left:4px solid ${LINE}; color:#4e5968;`,
  PRE: `margin:0 0 12px; padding:12px 14px; background:${SOFT}; border-radius:8px; font-family:${MONO}; font-size:13px; line-height:1.6; white-space:pre-wrap; word-break:break-all;`,
  CODE: `font-family:${MONO}; background:${SOFT}; padding:1px 4px; border-radius:4px; font-size:0.92em;`,
  TABLE: 'border-collapse:collapse; margin:0 0 12px;',
  TH: `border:1px solid ${LINE}; padding:6px 10px; background:${SOFT}; font-weight:700;`,
  TD: `border:1px solid ${LINE}; padding:6px 10px;`,
  A: 'color:#3182f6; text-decoration:underline;',
  HR: `border:none; border-top:1px solid ${LINE}; margin:20px 0;`,
  IMG: 'max-width:100%; height:auto;',
  STRONG: 'font-weight:700;',
  B: 'font-weight:700;',
  EM: 'font-style:italic;',
  I: 'font-style:italic;',
  U: 'text-decoration:underline;',
  S: 'text-decoration:line-through;',
}

const MATH = '[data-type="math-inline"], [data-type="math-block"]'

// 수식 하나 → PNG <img>
async function mathToImg(src, toPng) {
  const r = src.getBoundingClientRect()
  const w = Math.max(1, Math.ceil(r.width))
  const h = Math.max(1, Math.ceil(r.height))
  // 다크 모드에서도 검은 글자로: 잠깐 원본 글자색을 바꿔 그린 뒤 되돌려요 (안쪽 글자는 이 색을 물려받아요)
  const prev = src.style.color
  src.style.color = TEXT
  let dataUrl
  try {
    dataUrl = await toPng(src, { pixelRatio: 3, backgroundColor: '#ffffff', width: w, height: h, style: { margin: '0', background: '#ffffff' } })
  } finally {
    src.style.color = prev
  }
  const img = document.createElement('img')
  img.src = dataUrl
  img.width = w
  img.height = h
  img.alt = src.getAttribute('data-latex') || '수식'
  img.setAttribute('style', `width:${w}px; height:${h}px; vertical-align:middle;`)
  return img
}

function clean(el) {
  for (const a of [...el.attributes]) {
    const n = a.name.toLowerCase()
    if (n === 'id' || n === 'class' || n.startsWith('data-') || n.startsWith('on') || n === 'contenteditable' || n === 'draggable' || n === 'target' || n === 'rel') el.removeAttribute(a.name)
  }
  const base = BASE[el.tagName]
  if (el.tagName === 'CODE' && el.parentElement?.tagName === 'PRE') el.setAttribute('style', 'background:transparent; padding:0; font-family:inherit; font-size:inherit; color:inherit;')
  else if (base) el.setAttribute('style', `${base} ${el.getAttribute('style') || ''}`.trim())
  if (el.tagName === 'IMG') {
    el.style.cursor = ''
    const src = el.getAttribute('src') || ''
    if (src && !/^(data:|https?:)/i.test(src)) el.setAttribute('src', new URL(src, SITE_ORIGIN).href)
  }
  if (el.tagName === 'A') {
    const href = el.getAttribute('href') || ''
    if (href && !/^https?:/i.test(href)) el.setAttribute('href', new URL(href, SITE_ORIGIN).href)
  }
}

// 본문 요소(화면에 그려진 것) → { html, text, math }
export async function buildNaverHtml(bodyEl, { photos = true } = {}) {
  const { toPng } = await import('html-to-image')
  const maths = [...bodyEl.querySelectorAll(MATH)]
  const imgs = []
  for (const m of maths) imgs.push(await mathToImg(m, toPng))

  const clone = bodyEl.cloneNode(true)
  // 수식 그림을 넣기 전에: 허락하지 않았으면 본문의 data: 사진(비공개 글 사진)을 빼요
  let skipped = 0
  if (!photos) clone.querySelectorAll('img').forEach((im) => {
    if (/^data:/i.test(im.getAttribute('src') || '')) { im.remove(); skipped++ }
  })
  const cmaths = [...clone.querySelectorAll(MATH)]
  cmaths.forEach((m, i) => {
    if (m.getAttribute('data-type') === 'math-block') {
      const p = document.createElement('p')
      p.setAttribute('style', 'text-align:center; margin:12px 0;')
      p.appendChild(imgs[i])
      m.replaceWith(p)
    } else m.replaceWith(imgs[i])
  })
  clone.querySelectorAll('*').forEach(clean)
  const wrap = document.createElement('div')
  wrap.setAttribute('style', `color:${TEXT}; font-size:12pt; line-height:1.8;`)
  wrap.append(...clone.childNodes)
  return { html: wrap.outerHTML, text: bodyEl.innerText, math: maths.length, skipped }
}

export const HOST_DIR = 'public/naver'
const RAW = `https://raw.githubusercontent.com/${OWNER}/${PUBLIC_REPO}/${BRANCH}`

// html 안의 data: 그림을 공개 저장소에 올리고 전체 주소로 바꿔요 (이미 있으면 다시 올리지 않음, 커밋 1개)
async function hostImages(html) {
  const { dataUrlToFile } = await import('./image.js')
  const { commitWith } = await import('./publish.js')
  const re = /(<img\b[^>]*?\bsrc=")(data:[^"]+)(")/gi
  const found = [...new Set([...html.matchAll(re)].map((m) => m[2]))]
  if (!found.length) return { html, uploaded: 0 }
  const map = new Map()
  const files = []
  for (const d of found) {
    const f = await dataUrlToFile(d)
    const path = `${HOST_DIR}/${f.path.split('/').pop()}`
    map.set(d, `${RAW}/${path}`)
    files.push({ path, base64: f.base64 })
  }
  const { result } = await commitWith(async (ctx) => {
    const need = []
    for (const f of files) if (!(await ctx.exists(f.path))) need.push(f)
    return { files: need, result: need.length }
  }, `네이버 복사용 그림 ${files.length}개`)
  return { html: html.replace(re, (all, a, d, b) => `${a}${map.get(d) || d}${b}`), uploaded: result }
}

// 클립보드에 리치 텍스트로. 클립보드 쓰기는 누른 순간에 시작하고 내용은 준비되면 채워요(올리기에 몇 초 걸려서)
// photos: 비공개 글의 data: 사진도 올릴지 (사용자가 허락했을 때만)
export async function copyForNaver(bodyEl, { photos = false } = {}) {
  const job = (async () => {
    const r = await buildNaverHtml(bodyEl, { photos })
    const h = await hostImages(r.html)
    return { ...r, html: h.html, uploaded: h.uploaded }
  })()
  try {
    await navigator.clipboard.write([new ClipboardItem({
      'text/html': job.then((r) => new Blob([r.html], { type: 'text/html' })),
      'text/plain': job.then((r) => new Blob([r.text], { type: 'text/plain' })),
    })])
    return await job
  } catch (e) {
    const r = await job // 올리기 실패면 여기서 그 오류가 나가요
    const box = document.createElement('div')
    box.contentEditable = 'true'
    box.style.cssText = 'position:fixed; left:-10000px; top:0;'
    box.innerHTML = r.html
    document.body.appendChild(box)
    const range = document.createRange()
    range.selectNodeContents(box)
    const sel = window.getSelection()
    sel.removeAllRanges()
    sel.addRange(range)
    const ok = document.execCommand('copy')
    sel.removeAllRanges()
    box.remove()
    if (!ok) throw new Error('클립보드에 복사하지 못했어요. 다시 한 번 눌러 주세요.')
    return r
  }
}
