// 홈페이지 저장소에 발행 (Git Data API).
// ref → commit → 최신 파일 읽기 → 변경분만 병합 → 새 사진 blob(최대 4개 동시) → tree → commit → ref 업데이트(force: false)
// 를 커밋 1개로 해요. 재시도는 공통 함수로 최대 2회(409/422면 최신 상태를 다시 읽어 처음부터).
import { gh, GhError, OWNER, PUBLIC_REPO, BRANCH, limitAll } from './github.js'
import { withRetry } from './retry.js'
import { getToken } from './admin.js'
import { extractImages, imagePaths } from './image.js'

const R = `/repos/${OWNER}/${PUBLIC_REPO}`
export const POSTS_PATH = 'public/data/posts.json'
// 예전 ref에 속지 않기: 내가 옮긴 ref를 60초 기억하고, 그사이 읽은 ref가 「옮기기 전」이면 기억한 커밋을 써요.
let refMemo = null // { prev, head, at }

function needToken() {
  const t = getToken()
  if (!t) throw new Error('관리자 로그인이 필요해요.')
  return t
}

// build(ctx) → { files: [{ path, text } | { path, base64 } | { path, remove: true }], result }
// guard()는 ref 업데이트 바로 전에 불러요. 취소된 저장이면 throw해서 커밋이 생기지 않아요.
export async function commitWith(build, message, { guard } = {}) {
  const token = needToken()
  return withRetry(async (attempt) => {
    const ref = await gh(`${R}/git/ref/heads/${BRANCH}`, { token })
    let head = ref.object.sha
    if (refMemo && Date.now() - refMemo.at < 60000 && head === refMemo.prev) head = refMemo.head
    const commit = await gh(`${R}/git/commits/${head}`, { token })
    let treeSet = null
    const ctx = {
      head,
      async readText(path) {
        try {
          return await gh(`${R}/contents/${path}?ref=${head}`, { token, raw: true })
        } catch (e) {
          if (e instanceof GhError && e.status === 404) return null
          throw e
        }
      },
      async exists(path) {
        if (!treeSet) {
          const t = await gh(`${R}/git/trees/${commit.tree.sha}?recursive=1`, { token })
          treeSet = new Set(t.tree.filter((x) => x.type === 'blob').map((x) => x.path))
        }
        return treeSet.has(path)
      },
    }
    const { files, result } = await build(ctx)
    if (!files.length) return { commitSha: null, result, attempts: attempt + 1 } // 바뀐 것이 없으면 커밋하지 않아요
    const bin = files.filter((f) => f.base64)
    const shas = await limitAll(bin, 4, (f) => gh(`${R}/git/blobs`, { token, method: 'POST', body: { content: f.base64, encoding: 'base64' } }).then((b) => b.sha))
    const blobSha = new Map(bin.map((f, i) => [f.path, shas[i]]))
    const tree = files.map((f) =>
      f.remove ? { path: f.path, mode: '100644', type: 'blob', sha: null }
        : f.base64 ? { path: f.path, mode: '100644', type: 'blob', sha: blobSha.get(f.path) }
          : { path: f.path, mode: '100644', type: 'blob', content: f.text },
    )
    const newTree = await gh(`${R}/git/trees`, { token, method: 'POST', body: { base_tree: commit.tree.sha, tree } })
    const newCommit = await gh(`${R}/git/commits`, { token, method: 'POST', body: { message, tree: newTree.sha, parents: [head] } })
    guard?.()
    await gh(`${R}/git/refs/heads/${BRANCH}`, { token, method: 'PATCH', body: { sha: newCommit.sha, force: false } })
    refMemo = { prev: head, head: newCommit.sha, at: Date.now() }
    return { commitSha: newCommit.sha, result, attempts: attempt + 1 }
  }, { onRetry: (e) => { if (e instanceof GhError && (e.status === 409 || e.status === 422)) refMemo = null } })
}

function guardPublic(post) {
  // 마지막 안전장치: 비공개 글은 공개 저장소에 절대 쓰지 않아요.
  if (post && post.isPublic === false) throw new Error('비공개 글은 공개 저장소에 발행할 수 없어요.')
}

// ops: { upsert: [post], remove: [id] } → 최신 posts.json에 이 변경분만 병합해서 커밋 1개로 발행
export async function publishPosts({ upsert = [], remove = [] }, message, opts) {
  upsert.forEach(guardPublic)
  // 사진 분리는 한 번만 (재시도해도 같은 결과)
  const prepared = []
  const allFiles = new Map()
  for (const p of upsert) {
    const { html, files } = await extractImages(p.html)
    files.forEach((b64, path) => allFiles.set(path, b64))
    prepared.push({ ...p, html })
  }
  const ids = new Set([...prepared.map((p) => String(p.id)), ...remove.map(String)])

  return commitWith(async (ctx) => {
    const raw = await ctx.readText(POSTS_PATH)
    const latest = raw ? JSON.parse(raw) : []
    const before = new Map(latest.map((p) => [String(p.id), p]))
    // 지울 글이 이미 없고 올릴 글도 없으면 커밋하지 않아요 (비공개 저장 때 「공개본이 있으면 내리기」)
    if (!prepared.length && !remove.some((id) => before.has(String(id)))) return { files: [], result: { posts: latest, published: [], removedImages: [], unchanged: true } }
    let merged = latest.filter((p) => !remove.map(String).includes(String(p.id)))
    for (const p of prepared) {
      const i = merged.findIndex((x) => String(x.id) === String(p.id))
      if (i >= 0) merged[i] = p
      else merged.push(p)
    }
    merged.forEach(guardPublic)

    const files = [{ path: POSTS_PATH, text: `${JSON.stringify(merged, null, 2)}\n` }]
    // 새 사진: 저장소에 이미 있으면 다시 올리지 않음
    for (const [path, base64] of allFiles) {
      if (!(await ctx.exists(path))) files.push({ path, base64 })
    }
    // 바뀐 글에서 빠진 사진: 다른 어떤 글에서도 쓰지 않을 때만 삭제
    const used = new Set()
    merged.forEach((p) => imagePaths(p.html).forEach((x) => used.add(x)))
    const dropped = new Set()
    ids.forEach((id) => imagePaths(before.get(id)?.html).forEach((x) => { if (!used.has(x)) dropped.add(x) }))
    for (const path of dropped) {
      if (await ctx.exists(path)) files.push({ path, remove: true })
    }
    return { files, result: { posts: merged, published: prepared, removedImages: [...dropped] } }
  }, message || `글 발행: ${[...ids].join(', ')}`, opts)
}

export const removePosts = (ids, message) => publishPosts({ remove: ids }, message || `글 삭제: ${ids.join(', ')}`)

// 공개 저장소의 파일 하나 → base64 (1MB 넘으면 blob API로). ref를 주면 그 커밋 기준.
export async function readPublicFileB64(path, ref) {
  const token = needToken()
  const meta = await gh(`${R}/contents/${path}${ref ? `?ref=${ref}` : ''}`, { token })
  if (meta.content) return meta.content.replace(/\s/g, '')
  const blob = await gh(`${R}/git/blobs/${meta.sha}`, { token })
  return String(blob.content || '').replace(/\s/g, '')
}

// 지금은 없는 파일을 Git 기록에서 찾기: 그 경로를 마지막으로 바꾼 커밋(= 삭제 커밋)의 부모에서 읽어요.
export async function readDeletedPublicFileB64(path) {
  const token = needToken()
  const list = await gh(`${R}/commits?path=${encodeURIComponent(path)}&per_page=1`, { token })
  const parent = list?.[0]?.parents?.[0]?.sha
  if (!parent) return null
  try {
    return await readPublicFileB64(path, parent)
  } catch (e) {
    if (e instanceof GhError && e.status === 404) return null
    throw e
  }
}

// 공개 데이터 JSON(about, publications, events) 커밋. update(latest) → 새 데이터
export async function commitSiteData(name, update, message) {
  const path = `public/data/${name}.json`
  return commitWith(async (ctx) => {
    const raw = await ctx.readText(path)
    const latest = raw ? JSON.parse(raw) : {}
    const next = { ...update(latest), updatedAt: new Date().toISOString() }
    return { files: [{ path, text: `${JSON.stringify(next, null, 2)}\n` }], result: next }
  }, message || `${name} 수정`)
}
