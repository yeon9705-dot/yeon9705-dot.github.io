// 글 본문의 data URL 사진 → 파일로 분리하기 위한 도우미
import DOMPurify from 'dompurify'

export const IMAGE_DIR = 'public/journal/images'
export const IMAGE_URL = '/journal/images'

const EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp', 'image/avif': 'avif' }

function parseDataUrl(url) {
  const m = String(url).match(/^data:([^;,]+)((?:;[^;,]*)*),(.*)$/s)
  if (!m) return null
  const mime = m[1].toLowerCase()
  const isB64 = /;base64/i.test(m[2])
  return { mime, isB64, data: m[3] }
}

function b64ToBytes(b64) {
  const bin = atob(b64.replace(/\s/g, ''))
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}
function bytesToB64(bytes) {
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(bin)
}

async function sha16(bytes) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  return [...h].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 16)
}

// SVG는 파일로 올리지 않고 정화한 뒤 PNG로 바꿔요.
async function svgToPng(svgText) {
  const clean = DOMPurify.sanitize(svgText, { USE_PROFILES: { svg: true, svgFilters: true } })
  const doc = new DOMParser().parseFromString(clean, 'image/svg+xml')
  const svg = doc.documentElement
  let w = parseFloat(svg.getAttribute('width'))
  let h = parseFloat(svg.getAttribute('height'))
  const vb = (svg.getAttribute('viewBox') || '').split(/[\s,]+/).map(Number)
  if (!(w > 0 && h > 0) && vb.length === 4) { w = vb[2]; h = vb[3] }
  if (!(w > 0 && h > 0)) { w = 800; h = 600 }
  svg.setAttribute('width', w)
  svg.setAttribute('height', h)
  const blob = new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' })
  const url = URL.createObjectURL(blob)
  try {
    const img = await new Promise((resolve, reject) => {
      const im = new Image()
      im.onload = () => resolve(im)
      im.onerror = () => reject(new Error('SVG를 그리지 못했어요.'))
      im.src = url
    })
    const c = document.createElement('canvas')
    c.width = Math.round(w)
    c.height = Math.round(h)
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
    const png = c.toDataURL('image/png')
    return b64ToBytes(png.split(',')[1])
  } finally {
    URL.revokeObjectURL(url)
  }
}

// 에디터에 넣을 때: SVG면 PNG data URL로, 아니면 그대로 (원본 해상도 유지, 재압축 없음)
export async function editorImageSrc(dataUrl) {
  const p = parseDataUrl(dataUrl)
  if (!p || p.mime !== 'image/svg+xml') return dataUrl
  const text = p.isB64 ? new TextDecoder().decode(b64ToBytes(p.data)) : decodeURIComponent(p.data)
  return `data:image/png;base64,${bytesToB64(await svgToPng(text))}`
}

// data URL 하나 → { path, url, base64 }. 원본 바이트 그대로(리사이즈·재압축 없음).
export async function dataUrlToFile(dataUrl) {
  const p = parseDataUrl(dataUrl)
  if (!p || !p.mime.startsWith('image/')) throw new Error('사진 형식을 읽지 못했어요.')
  let bytes
  let ext
  if (p.mime === 'image/svg+xml') {
    const text = p.isB64 ? new TextDecoder().decode(b64ToBytes(p.data)) : decodeURIComponent(p.data)
    bytes = await svgToPng(text)
    ext = 'png'
  } else {
    bytes = p.isB64 ? b64ToBytes(p.data) : new TextEncoder().encode(decodeURIComponent(p.data))
    ext = EXT[p.mime] || 'png'
  }
  const name = `${await sha16(bytes)}.${ext}`
  return { path: `${IMAGE_DIR}/${name}`, url: `${IMAGE_URL}/${name}`, base64: bytesToB64(bytes) }
}

// 본문 html 안의 data URL 사진을 모두 파일 주소로 바꿔요. → { html, files: Map(path → base64) }
export async function extractImages(html) {
  const files = new Map()
  const re = /(<img\b[^>]*?\bsrc=")(data:[^"]+)(")/gi
  const found = [...String(html || '').matchAll(re)].map((m) => m[2])
  const map = new Map()
  for (const d of new Set(found)) {
    const f = await dataUrlToFile(d)
    map.set(d, f.url)
    files.set(f.path, f.base64)
  }
  const out = String(html || '').replace(re, (all, a, d, b) => `${a}${map.get(d) || d}${b}`)
  return { html: out, files }
}

// 본문이 쓰는 사진 파일 경로들 (저장소 경로로)
export function imagePaths(html) {
  const set = new Set()
  const re = new RegExp(`${IMAGE_URL}/([A-Za-z0-9._-]+)`, 'g')
  for (const m of String(html || '').matchAll(re)) set.add(`${IMAGE_DIR}/${m[1]}`)
  return set
}
