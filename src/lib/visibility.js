// 공개 / 비공개 저장과 전환. 저장 대기열(saveQueue.js)이 한 건씩 불러요.
// - 공개 저장: 공개 발행이 성공한 뒤, 비공개 사본이 있으면 private에서 지워요.
// - 비공개 저장: private에 「먼저」 저장한 뒤 공개본이 있으면 내려요.
//   공개 사진이 나중에 지워져도 깨지지 않게 본문 사진을 data URL로 넣어 저장해요.
//   사진을 못 읽으면 Git 기록(삭제 커밋의 부모)에서 찾고, 그래도 없으면 공개본을 내리지 않고 멈춰요.
// - 삭제 = 휴지통으로 이동: 비공개 저장소에 isDeleted로 먼저 저장한 뒤 공개본을 내려요. (공개 저장소에는 휴지통 정보를 남기지 않아요)
import { publishPosts, readPublicFileB64, readDeletedPublicFileB64 } from './publish.js'
import { savePrivatePost, removePrivatePost, cachedPrivatePosts, writeWith, readPrivateFresh } from './privateNotes.js'
import { sleep } from './github.js'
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

// guard: 휴지통으로 옮겨 취소된 저장이면 PUT·ref 업데이트 직전에 throw (saveQueue가 넘겨줘요)
export async function savePublic(post, { wasPrivate = false, isNew = false, guard } = {}) {
  const p = { ...post, isPublic: true }
  const { result } = await publishPosts({ upsert: [p] }, `${isNew ? '글 발행' : '글 수정'}: ${p.title}`, { guard })
  const published = result.published[0]
  if (wasPrivate || hasPrivateCopy(p.id)) {
    try {
      await removePrivatePost(p.id, { guard })
    } catch (e) {
      if (e?.cancelled) throw e
      throw new Error(`공개 게시는 됐지만 비공개 사본을 지우지 못했어요: ${e.message}`)
    }
  }
  return published
}

export async function savePrivate(post, { guard } = {}) {
  const html = await inlinePublicImages(post.html) // 실패하면 여기서 멈춤 → 공개본 그대로
  const p = { ...post, html, isPublic: false }
  await savePrivatePost(p, { guard })
  // 발행 응답을 못 받은 글일 수도 있으니, 공개본이 있는지 최신 posts.json으로 확인해서 반드시 내려요.
  try {
    const r = await publishPosts({ remove: [p.id] }, `비공개로 전환: ${p.id}`, { guard })
    return { post: p, unpublished: !r.result.unchanged }
  } catch (e) {
    if (e?.cancelled) throw e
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

// 휴지통 작업 묶음을 커밋 (비공개 저장소 1개 + 공개본이 있으면 공개 저장소 1개)
// ops: [{ kind, id, post, viaTrash }] — 글마다 「바라는 최종 상태」만 남은 것
//  - trash: 비공개 저장소에 휴지통 사본(isDeleted). 사본은 비공개 파일 → 공개 posts.json → 저장하려던 내용(op.post) 순서로 찾아요
//  - restore: 비공개 글로. 휴지통 사본이 아직 없으면(묶음 안에서 이동→복원) op.post를 비공개 글로 저장
//  - purge: 휴지통에 있는 글만 지움. 묶음 안에서 이동→영구 삭제(viaTrash)면 휴지통을 거치지 않은 글도 지움
//  공개본이 있으면 trash·restore·(viaTrash인) purge 모두 공개본을 내려요. 사진은 먼저 data URL로 옮겨요.
// 지울 글이 어디에도 없으면 2초 뒤 한 번 더 읽어 확인한 뒤 성공으로 봐요 (커밋 직후 예전 파일 대비).
export async function applyTrashOps(ops) {
  const deletedAt = new Date().toISOString()
  const byId = new Map(ops.map((o) => [String(o.id), o]))
  let pub = new Map((await readPublicPosts()).map((p) => [String(p.id), p]))
  let priv = new Map((await readPrivateFresh()).map((p) => [String(p.id), p]))
  const missing = ops.filter((o) => !pub.has(String(o.id)) && !priv.has(String(o.id)))
  if (missing.length && missing.some((o) => o.kind === 'purge' || !o.post?.html)) {
    await sleep(2000)
    pub = new Map((await readPublicPosts()).map((p) => [String(p.id), p]))
    priv = new Map((await readPrivateFresh()).map((p) => [String(p.id), p]))
  }
  // 공개본을 내릴 글과, 비공개 파일에 새로 넣을 사본
  const unpublish = new Set()
  const copies = new Map()
  for (const o of ops) {
    const id = String(o.id)
    const p = pub.get(id)
    if (p && (o.kind !== 'purge' || o.viaTrash)) unpublish.add(id)
    // fresh: 멈춘 저장의 더 새 내용 → 저장소에 있는 글보다 그것을 써요
    if (o.kind === 'purge' || (priv.has(id) && !o.fresh)) continue
    const src = o.fresh ? o.post : p || o.post
    if (!src?.html && src?.html !== '') continue
    try {
      const html = await inlinePublicImages(src.html)
      const base = { ...src, html, isPublic: false }
      delete base.isDeleted; delete base.deletedAt; delete base.wasPublic
      copies.set(id, o.kind === 'trash' ? { ...base, isDeleted: true, deletedAt, wasPublic: !!p } : base)
    } catch (e) {
      throw new Error(`「${src.title || id}」 ${e.message}`)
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
      if (op.kind !== 'purge' && copies.has(String(x.id))) { next.push(copies.get(String(x.id))); continue }
      if (op.kind === 'trash') next.push({ ...x, isPublic: false, isDeleted: true, deletedAt, wasPublic: unpublish.has(String(x.id)) || !!x.wasPublic })
      else if (op.kind === 'restore') {
        const { isDeleted, deletedAt: d, wasPublic, ...rest } = x
        next.push({ ...rest, isPublic: false })
      } else if (!x.isDeleted && !op.viaTrash) next.push(x) // 다른 곳에서 복원된 글은 지우지 않아요
    }
    for (const [id, c] of copies) if (!next.some((x) => sameId(x.id, id))) next.push(c)
    return next
  }, `휴지통: ${msg}`)
  const pubIds = [...unpublish]
  if (!pubIds.length) return { unpublished: [] }
  try {
    const r = await publishPosts({ remove: pubIds }, `글 삭제(휴지통): ${pubIds.join(', ')}`)
    return { unpublished: r.result.unchanged ? [] : pubIds }
  } catch (e) {
    // 응답을 못 받았을 수도 있으니 공개 저장소를 다시 읽어, 정말 남아 있는 글만 되돌려요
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
