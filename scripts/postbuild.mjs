// 빌드 뒤 처리 (GitHub Pages용)
// 1) 경로마다 index.html을 만들어 새로고침해도 404가 나지 않게 해요.
// 2) 공개 글마다 /journal/<id>/index.html 을 만들고 제목·설명·og 태그를 넣어요.
// 3) 초안과 isPublic === false 글은 페이지를 만들지 않고, isPublic === false 글은 배포되는 posts.json에서도 빼요.
// 4) 없는 주소용 404.html을 만들어요.
import fs from 'node:fs'
import path from 'node:path'

const DIST = path.resolve('dist')
const SITE_NAME = '누룽지 노트'
const SITE_DESC = '누룽지 노트 · 연구 일지와 연구 실적'
const ROUTES = [
  ['about', '내 소개'],
  ['journal', '연구 일지'],
  ['papers', '논문 레이더'],
  ['publications', '연구 실적'],
  ['calendar', '캘린더'],
  ['write', '글쓰기'],
]

const base = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8')

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
}

function page(title, desc) {
  const t = esc(title ? `${title} · ${SITE_NAME}` : SITE_NAME)
  const d = esc(desc || SITE_DESC)
  return base
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${t}</title>`)
    .replace(/(<meta name="description" content=")[^"]*(")/, `$1${d}$2`)
    .replace(/(<meta property="og:title" content=")[^"]*(")/, `$1${t}$2`)
    .replace(/(<meta property="og:description" content=")[^"]*(")/, `$1${d}$2`)
}

function write(rel, html) {
  const file = path.join(DIST, rel, 'index.html')
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, html)
}

for (const [p, title] of ROUTES) write(p, page(title))

// 글
const postsFile = path.join(DIST, 'data', 'posts.json')
let posts = []
if (fs.existsSync(postsFile)) posts = JSON.parse(fs.readFileSync(postsFile, 'utf8'))
const deployed = posts.filter((p) => p.isPublic !== false)
fs.writeFileSync(postsFile, JSON.stringify(deployed))
let n = 0
for (const p of deployed) {
  if (p.draft) continue
  const text = String(p.html || '').replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140)
  write(path.join('journal', String(p.id)), page(p.title, text))
  n++
}

fs.writeFileSync(path.join(DIST, '404.html'), page('페이지를 찾을 수 없어요'))
console.log(`postbuild: 경로 ${ROUTES.length}개, 공개 글 ${n}개, 배포 posts.json ${deployed.length}개 (비공개 ${posts.length - deployed.length}개 제외), 404.html`)
