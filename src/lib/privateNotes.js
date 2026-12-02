// 비공개 글: 별도 private 저장소의 private-posts.json 에만 저장해요.
// - 관리자일 때만 호출해요. 방문자 화면에서는 이 저장소로 요청 자체가 없어요.
// - 커밋 직전에 저장소가 실제로 private인지 확인하고, public이거나 확인할 수 없으면 저장을 거부해요.
import { useSyncExternalStore } from 'react'
import { gh, GhError, OWNER, PRIVATE_REPO, utf8ToB64, b64ToUtf8, sleep } from './github.js'
import { getToken, isAdmin, onLogout } from './admin.js'

const R = `/repos/${OWNER}/${PRIVATE_REPO}`
export const PRIVATE_PATH = 'private-posts.json'
// 메모리에만 둬요 (로그아웃하면 즉시 제거). 관리자 화면이 구독해서 🔒 글을 보여 줘요.
let cache = null
let loadError = ''
const subs = new Set()
let snap = { posts: null, error: '' }
function setCache(posts, error = '') {
  cache = posts
  loadError = error
  snap = { posts: cache, error: loadError }
  subs.forEach((f) => f())
}
onLogout(() => setCache(null, ''))
export function usePrivatePosts() {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f) }, () => snap)
}
// 휴지통 글 (isDeleted). 관리자 메모리에만 있어요.
export function useTrashPosts() {
  const s = usePrivatePosts()
  return (s.posts || []).filter((p) => p.isDeleted)
}

function needAdmin() {
  if (!isAdmin()) throw new Error('관리자만 비공개 글을 다룰 수 있어요.')
  return getToken()
}

const HELP = {
  missing: `GitHub에서 Private 저장소 「${PRIVATE_REPO}」를 만들고(README 추가) 토큰의 저장소 선택에 넣어 주세요.`,
  public: `「${PRIVATE_REPO}」가 공개 저장소예요. Settings → General 맨 아래에서 Private으로 바꾼 뒤 다시 시도해 주세요.`,
  noperm: '토큰에 이 저장소의 Contents 읽기·쓰기 권한이 없어요.',
  unknown: '저장소 상태를 확인하지 못했어요. 잠시 뒤 다시 시도해 주세요.',
}

// → { ok, reason, message }
export async function checkPrivateRepo() {
  const token = needAdmin()
  try {
    const r = await gh(R, { token })
    if (r.private !== true) return { ok: false, reason: 'public', message: HELP.public }
    if (r.permissions && r.permissions.push === false) return { ok: false, reason: 'noperm', message: HELP.noperm }
    return { ok: true, reason: 'ok', message: `「${PRIVATE_REPO}」에 연결됐어요.` }
  } catch (e) {
    if (e instanceof GhError && e.status === 404) return { ok: false, reason: 'missing', message: HELP.missing }
    if (e instanceof GhError && e.status === 403) return { ok: false, reason: 'noperm', message: HELP.noperm }
    return { ok: false, reason: 'unknown', message: HELP.unknown }
  }
}

// 파일 읽기 → { posts, sha }. 1MB가 넘으면 raw로 읽어요.
async function readFile(token) {
  try {
    const meta = await gh(`${R}/contents/${PRIVATE_PATH}`, { token })
    let text
    if (meta.content && meta.encoding === 'base64' && meta.size <= 1000000) text = b64ToUtf8(meta.content)
    else text = await gh(`${R}/contents/${PRIVATE_PATH}`, { token, raw: true })
    return { posts: JSON.parse(text || '[]'), sha: meta.sha }
  } catch (e) {
    if (e instanceof GhError && e.status === 404) return { posts: [], sha: null }
    throw e
  }
}

export async function loadPrivatePosts() {
  const token = needAdmin()
  const chk = await checkPrivateRepo()
  if (!chk.ok) throw new Error(chk.message)
  const { posts } = await readFile(token)
  setCache(posts)
  return posts
}
export const cachedPrivatePosts = () => cache

// 관리자가 되면 한 번 불러와요. 실패해도 공개 글 화면은 그대로 쓰고, 안내만 남겨요.
let loading = null
export function ensurePrivateLoaded() {
  if (!isAdmin()) return Promise.resolve(null)
  if (cache) return Promise.resolve(cache)
  if (!loading) {
    loading = loadPrivatePosts()
      .catch((e) => { setCache(null, e.message || '비공개 글을 불러오지 못했어요.'); return null })
      .finally(() => { loading = null })
  }
  return loading
}

// update(posts) → 새 posts. sha 충돌(409/422)이면 다시 읽고 재시도.
export async function writeWith(update, message) {
  const token = needAdmin()
  for (let attempt = 0; ; attempt++) {
    const chk = await checkPrivateRepo() // 커밋 직전 확인
    if (!chk.ok) throw new Error(chk.message)
    const { posts, sha } = await readFile(token)
    const next = update(posts)
    if (JSON.stringify(next) === JSON.stringify(posts)) { setCache(posts); return posts } // 바뀐 것이 없으면 쓰지 않아요
    try {
      await gh(`${R}/contents/${PRIVATE_PATH}`, {
        token, method: 'PUT',
        body: { message, content: utf8ToB64(`${JSON.stringify(next, null, 2)}\n`), ...(sha ? { sha } : {}) },
      })
      setCache(next)
      return next
    } catch (e) {
      if (e instanceof GhError && (e.status === 409 || e.status === 422) && attempt < 3) {
        await sleep(400 * 2 ** attempt)
        continue
      }
      throw e
    }
  }
}

export function savePrivatePost(post) {
  const p = { ...post, isPublic: false }
  return writeWith((list) => {
    const i = list.findIndex((x) => String(x.id) === String(p.id))
    const next = [...list]
    if (i >= 0) next[i] = p
    else next.push(p)
    return next
  }, `비공개 글 저장: ${p.id}`)
}

export function removePrivatePost(id) {
  return writeWith((list) => list.filter((x) => String(x.id) !== String(id)), `비공개 글 삭제: ${id}`)
}
