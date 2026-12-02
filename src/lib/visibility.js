// 공개 / 비공개 저장과 전환. 저장 대기열(saveQueue.js)이 한 건씩 불러요.
// - 공개 저장: 공개 발행이 성공한 뒤, 비공개 사본이 있으면 private에서 지워요.
// - 비공개 저장: private에 「먼저」 저장한 뒤 공개본이 있으면 내려요.
//   공개 사진이 나중에 지워져도 깨지지 않게 본문 사진을 data URL로 넣어 저장해요.
//   사진을 못 읽으면 Git 기록(삭제 커밋의 부모)에서 찾고, 그래도 없으면 공개본을 내리지 않고 멈춰요.
// - 삭제 = 휴지통으로 이동: 비공개 저장소에 isDeleted로 먼저 저장한 뒤 공개본을 내려요. (공개 저장소에는 휴지통 정보를 남기지 않아요)
import { publishPosts, readPublicFileB64, readDeletedPublicFileB64 } from './publish.js'
import { savePrivatePost, removePrivatePost, cachedPrivatePosts, writeWith } from './privateNotes.js'
import { isExpired } from './trash.js'
import { GhError } from './github.js'
import { IMAGE_URL, IMAGE_DIR } from './image.js'

const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif' }

export class StillPublicError extends Error {}

// 본문의 공개 사진 주소(/journal/images/…)를 data URL로 바꿔요.
export async function inlinePublicImages(html) {
  const re = new RegExp(`(<img\\b[^>]*?\\bsrc=")(${IMAGE_URL}/([A-Za-z0-9._-]+))(")`, 'gi')
  const names = [...new Set([...String(html || '').matchAll(re)].map((m) => m[3]))]
  const map = new Map()
  for (const name of names) {
    const path = `${IMAGE_DIR}/${name}`
    let b64 = null
    try {
      b64 = await readPublicFileB64(path)
    } catch (e) {
      if (!(e instanceof GhError && e.status === 404)) throw e
    }
    if (!b64) b64 = await readDeletedPublicFileB64(path)
    if (!b64) throw new Error(`사진 ${name}을(를) 찾지 못해서 멈췄어요. 공개본은 그대로예요.`)
    const ext = name.split('.').pop().toLowerCase()
    map.set(name, `data:${MIME[ext] || 'image/png'};base64,${b64}`)
  }
  return String(html || '').replace(re, (all, a, url, name, b) => `${a}${map.get(name)}${b}`)
}

const hasPrivateCopy = (id) => (cachedPrivatePosts() || []).some((p) => String(p.id) === String(id))

export async function savePublic(post, { wasPrivate = false, isNew = false } = {}) {
  const p = { ...post, isPublic: true }
  const { result } = await publishPosts({ upsert: [p] }, `${isNew ? '글 발행' : '글 수정'}: ${p.title}`)
  const published = result.published[0]
  if (wasPrivate || hasPrivateCopy(p.id)) {
    try {
      await removePrivatePost(p.id)
    } catch (e) {
      throw new Error(`공개 게시는 됐지만 비공개 사본을 지우지 못했어요: ${e.message}`)
    }
  }
  return published
}

export async function savePrivate(post) {
  const html = await inlinePublicImages(post.html) // 실패하면 여기서 멈춤 → 공개본 그대로
  const p = { ...post, html, isPublic: false }
  await savePrivatePost(p)
  // 발행 응답을 못 받은 글일 수도 있으니, 공개본이 있는지 최신 posts.json으로 확인해서 반드시 내려요.
  try {
    const r = await publishPosts({ remove: [p.id] }, `비공개로 전환: ${p.id}`)
    return { post: p, unpublished: !r.result.unchanged }
  } catch (e) {
    throw new StillPublicError(`비공개 저장은 됐지만 공개본을 내리지 못했어요. 아직 공개 상태예요: ${e.message}`)
  }
}

// 글마다 지금 저장소에 있는 최신 updatedAt (공개는 최신 커밋의 posts.json, 비공개는 private-posts.json)
export async function latestVersions(ids) {
  const want = new Set(ids.map(String))
  const out = new Map()
  const put = (p) => {
    const id = String(p.id)
    if (want.has(id) && String(p.updatedAt || '') > String(out.get(id) || '')) out.set(id, p.updatedAt)
  }
  const { commitWith, POSTS_PATH } = await import('./publish.js')
  await commitWith(async (ctx) => {
    const raw = await ctx.readText(POSTS_PATH)
    ;(raw ? JSON.parse(raw) : []).forEach(put)
    return { files: [], result: null } // 읽기만 하고 커밋하지 않아요
  })
  const { loadPrivatePosts } = await import('./privateNotes.js')
  try { (await loadPrivatePosts()).forEach(put) } catch (e) { /* 비공개 저장소를 못 읽으면 공개본만 비교 */ }
  return out
}

const sameId = (a, b) => String(a) === String(b)

// 최신 posts.json 전체
async function readPublicPosts() {
  const { commitWith, POSTS_PATH } = await import('./publish.js')
  let list = []
  await commitWith(async (ctx) => {
    const raw = await ctx.readText(POSTS_PATH)
    list = raw ? JSON.parse(raw) : []
    return { files: [], result: null } // 읽기만
  })
  return list
}

// 휴지통 작업 묶음을 커밋 (비공개 저장소 1개 + 공개 글이 있으면 공개 저장소 1개)
// ops: [{ kind: 'trash' | 'restore' | 'purge', id }]
// 이동 순서: (공개 글이면 사진을 data URL로) → 비공개 저장소에 저장 성공 → 그다음 공개본 삭제.
// 사진을 하나라도 못 읽으면 아무것도 쓰지 않고 멈춰요. 공개본 삭제가 실패하면 공개본이 그대로인 글의 휴지통 사본을 되돌려요.
export async function applyTrashOps(ops) {
  const deletedAt = new Date().toISOString()
  const byId = new Map(ops.map((o) => [String(o.id), o]))
  const trashIds = ops.filter((o) => o.kind === 'trash').map((o) => String(o.id))
  const copies = new Map()
  if (trashIds.length) {
    const pub = new Map((await readPublicPosts()).map((p) => [String(p.id), p]))
    for (const id of trashIds) {
      const p = pub.get(id)
      if (!p) continue
      try {
        copies.set(id, { ...p, html: await inlinePublicImages(p.html), isPublic: false, isDeleted: true, deletedAt, wasPublic: true })
      } catch (e) {
        throw new Error(`「${p.title}」 ${e.message}`)
      }
    }
  }
  const n = { trash: 0, restore: 0, purge: 0 }
  ops.forEach((o) => { n[o.kind] += 1 })
  const msg = Object.entries(n).filter(([, c]) => c).map(([k, c]) => `${{ trash: '휴지통으로 이동', restore: '복원', purge: '영구 삭제' }[k]} ${c}`).join(', ')
  await writeWith((list) => {
    const next = []
    for (const x of list) {
      const op = byId.get(String(x.id))
      if (!op) { next.push(x); continue }
      if (op.kind === 'trash') next.push({ ...x, isPublic: false, isDeleted: true, deletedAt, wasPublic: copies.has(String(x.id)) || !!x.wasPublic })
      else if (op.kind === 'restore') {
        if (!x.isDeleted) { next.push(x); continue }
        const { isDeleted, deletedAt: d, wasPublic, ...rest } = x
        next.push({ ...rest, isPublic: false })
      } else if (!x.isDeleted) next.push(x) // purge: 아직 휴지통에 있는 글만 지움
    }
    for (const [id, c] of copies) if (!next.some((x) => sameId(x.id, id))) next.push(c)
    return next
  }, `휴지통: ${msg}`)
  const pubIds = [...copies.keys()]
  if (!pubIds.length) return { unpublished: [] }
  try {
    const r = await publishPosts({ remove: pubIds }, `글 삭제(휴지통): ${pubIds.join(', ')}`)
    return { unpublished: r.result.unchanged ? [] : pubIds }
  } catch (e) {
    let still = new Set(pubIds)
    try {
      const now = new Set((await readPublicPosts()).map((p) => String(p.id)))
      still = new Set(pubIds.filter((id) => now.has(id)))
    } catch (e2) { /* 확인 못 하면 그대로라고 봐요 */ }
    if (!still.size) return { unpublished: pubIds }
    try {
      await writeWith((list) => list.filter((x) => !(still.has(String(x.id)) && x.isDeleted && x.deletedAt === deletedAt)), `휴지통 이동 취소: ${[...still].join(', ')}`)
    } catch (e3) { /* 되돌리지 못해도 공개본은 남아 있어요 */ }
    throw new Error(`공개본을 내리지 못해서 휴지통으로 옮기지 않았어요: ${e.message}`)
  }
}

// 30일 자동 삭제: 커밋 직전의 최신 파일에서 다시 판정해요 (다른 기기에서 복원한 글은 지우지 않음)
export async function purgeExpired() {
  if (!(cachedPrivatePosts() || []).some((p) => p.isDeleted && isExpired(p))) return 0
  let count = 0
  await writeWith((list) => {
    const now = new Date()
    const next = list.filter((x) => !(x.isDeleted && isExpired(x, now)))
    count = list.length - next.length
    return next
  }, '휴지통 자동 정리 (30일 지남)')
  return count
}
