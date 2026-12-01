// 공개 / 비공개 저장과 전환. 저장 대기열(saveQueue.js)이 한 건씩 불러요.
// - 공개 저장: 공개 발행이 성공한 뒤, 비공개 사본이 있으면 private에서 지워요.
// - 비공개 저장: private에 「먼저」 저장한 뒤 공개본이 있으면 내려요.
//   공개 사진이 나중에 지워져도 깨지지 않게 본문 사진을 data URL로 넣어 저장해요.
//   사진을 못 읽으면 Git 기록(삭제 커밋의 부모)에서 찾고, 그래도 없으면 공개본을 내리지 않고 멈춰요.
// - 삭제: 공개본을 먼저 내리고 비공개 사본도 지워요.
import { publishPosts, readPublicFileB64, readDeletedPublicFileB64 } from './publish.js'
import { savePrivatePost, removePrivatePost, cachedPrivatePosts } from './privateNotes.js'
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
    if (!b64) throw new Error(`사진 ${name}을(를) 찾지 못해서 비공개로 저장하지 않았어요. 공개본은 그대로예요.`)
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

export async function deletePost(id, { wasPrivate = false } = {}) {
  const r = await publishPosts({ remove: [id] }, `글 삭제: ${id}`)
  if (wasPrivate || hasPrivateCopy(id)) await removePrivatePost(id)
  return { unpublished: !r.result.unchanged }
}
