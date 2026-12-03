// 네이버 블로그용 복사 (관리자): 글 본문을 네이버 글쓰기 화면에 붙여 넣기 좋게 바꿔 리치 텍스트로 복사해요.
// - 서식: 사이트 CSS 대신 태그마다 정한 인라인 스타일(밝은 배경 기준)을 넣어요. 글에 이미 있는 style(정렬·글자색 등)은 그대로
// - 수식: 화면에 그려진 KaTeX를 글꼴째 3배 해상도 PNG로 (흰 배경, 검은 글자 — 다크 모드여도 같아요)
// - 사진: 어디에도 올리지 않고 「[사진 n]」 표시만 남겨요 (네이버에서 직접 넣기)
// - id·class·data-* 같은 사이트 전용 속성은 지워요
// - 네이버는 붙여 넣은 data: 그림을 버려요. 그래서 공개 글의 수식 그림만 공개 저장소 public/naver/<내용 해시>.png 로
//   올리고 그 전체 주소(raw.githubusercontent.com, 커밋 즉시 열림)를 넣어요. 비공개 글은 아무것도 올리지 않고
//   「[수식 n]」 표시를 남긴 뒤 그림을 하나씩 클립보드에 복사해 붙여 넣게 해요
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
async function mathToImg(m, toPng) {
  // 블록 수식은 줄 전체 폭이라 그대로 찍으면 양옆이 비어요 → 그리는 동안만 수식 폭으로 줄여요
  const disp = m.querySelector('.katex-display')
  const inner = disp?.querySelector(':scope > .katex')
  const src = disp || m
  const saved = disp ? [disp.style.cssText, inner?.style.cssText] : null
  if (disp) {
    disp.style.display = 'inline-block'
    disp.style.margin = '0'
    if (inner) inner.style.display = 'inline-block'
  }
  try {
    return await drawMath(m, src, toPng)
  } finally {
    if (disp) {
      disp.style.cssText = saved[0]
      if (inner) inner.style.cssText = saved[1]
    }
  }
}

async function drawMath(m, src, toPng) {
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
  img.alt = m.getAttribute('data-latex') || '수식'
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

const MARK = 'display:inline-block; padding:2px 8px; border:1px dashed #8b95a1; border-radius:4px; color:#4e5968; background:#f9fafb; font-size:10pt;'
function marker(text) {
  const s = document.createElement('span')
  s.setAttribute('style', MARK)
  s.textContent = `[${text}]`
  return s
}

// 본문 요소(화면에 그려진 것) → { html, text, math, photos, items }
// - 사진: 어디에도 올리지 않고 「[사진 n]」 표시만 (네이버에서 직접 넣어요)
// - 수식: hostMath(공개 글)면 그림으로, 아니면(비공개 글) 「[수식 n]」 표시 + items에 그림을 담아 하나씩 복사하게
export async function buildNaverHtml(bodyEl, { hostMath = false } = {}) {
  const { toPng } = await import('html-to-image')
  const maths = [...bodyEl.querySelectorAll(MATH)]
  const imgs = []
  for (const m of maths) imgs.push(await mathToImg(m, toPng))

  const clone = bodyEl.cloneNode(true)
  const photos = [...clone.querySelectorAll('img')]
  photos.forEach((im, i) => {
    const mk = marker(`사진 ${i + 1}`)
    const fig = im.closest('figure')
    if (fig && fig.querySelectorAll('img').length === 1) {
      const p = document.createElement('p')
      p.appendChild(mk)
      fig.replaceWith(p)
    } else im.replaceWith(mk)
  })
  const items = []
  ;[...clone.querySelectorAll(MATH)].forEach((m, i) => {
    let node = imgs[i]
    if (!hostMath) {
      items.push({ label: `수식 ${i + 1}`, src: imgs[i].src, tex: imgs[i].alt, width: imgs[i].width, height: imgs[i].height })
      node = marker(`수식 ${i + 1}`)
    }
    if (m.getAttribute('data-type') === 'math-block') {
      const p = document.createElement('p')
      p.setAttribute('style', 'text-align:center; margin:12px 0;')
      p.appendChild(node)
      m.replaceWith(p)
    } else m.replaceWith(node)
  })
  clone.querySelectorAll('*').forEach(clean)
  const wrap = document.createElement('div')
  wrap.setAttribute('style', `color:${TEXT}; font-size:12pt; line-height:1.8;`)
  wrap.append(...clone.childNodes)
  return { html: wrap.outerHTML, text: bodyEl.innerText, math: maths.length, photos: photos.length, items }
}

export const HOST_DIR = 'public/naver'
const RAW = `https://raw.githubusercontent.com/${OWNER}/${PUBLIC_REPO}/${BRANCH}`

// (공개 글만) html 안의 data: 수식 그림을 공개 저장소에 올리고 전체 주소로 바꿔요 (이미 있으면 다시 올리지 않음, 커밋 1개)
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
  }, `네이버 복사용 수식 그림 ${files.length}개`)
  return { html: html.replace(re, (all, a, d, b) => `${a}${map.get(d) || d}${b}`), uploaded: result }
}

// 그림 하나를 클립보드에 (네이버에 Ctrl+V 하면 네이버가 직접 올려요)
export async function copyImage(src) {
  const blob = fetch(src).then((r) => r.blob()).then((b) => (b.type === 'image/png' ? b : new Blob([b], { type: 'image/png' })))
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
}

// 클립보드에 리치 텍스트로. 클립보드 쓰기는 누른 순간에 시작하고 내용은 준비되면 채워요(올리기에 몇 초 걸려서)
// isPublic: 공개 글일 때만 수식 그림을 공개 저장소에 올려요. 비공개 글은 아무것도 올리지 않아요
export async function copyForNaver(bodyEl, { isPublic = false } = {}) {
  const job = (async () => {
    const r = await buildNaverHtml(bodyEl, { hostMath: isPublic })
    if (!isPublic) return { ...r, uploaded: 0 }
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
