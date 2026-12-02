// 휴지통 창 (관리자만). 휴지통 글은 비공개 저장소의 private-posts.json에만 있어요.
import { useEffect, useState } from 'react'
import Modal, { Confirm } from './Modal.jsx'
import { toast } from './ui.jsx'
import { useTrashPosts } from '../lib/privateNotes.js'
import { leftBadge, TRASH_DAYS } from '../lib/trash.js'

const fmt = (iso) => {
  const t = new Date(iso)
  if (!iso || Number.isNaN(t.getTime())) return '삭제일 알 수 없음'
  const p = (n) => String(n).padStart(2, '0')
  return `${t.getFullYear()}.${p(t.getMonth() + 1)}.${p(t.getDate())} ${p(t.getHours())}:${p(t.getMinutes())}`
}

export async function runExpiryCheck() {
  try {
    const { purgeExpired } = await import('../lib/visibility.js')
    const n = await purgeExpired()
    if (n) toast(`휴지통에서 ${TRASH_DAYS}일이 지난 연구 일지 ${n}개를 영구 삭제했어요`)
  } catch (e) { /* 실패하면 다음에 다시 시도해요 */ }
}

export default function TrashModal({ onClose }) {
  // 최근 삭제순, 삭제일을 알 수 없는 글은 맨 아래
  const at = (p) => Date.parse(p.deletedAt || '') || 0
  const trash = [...useTrashPosts()].sort((a, b) => at(b) - at(a))
  const [busy, setBusy] = useState('') // 진행 중인 글 id 또는 'all'
  const [ask, setAsk] = useState(null) // { kind: 'one', post } | { kind: 'all' }

  useEffect(() => { runExpiryCheck() }, [])

  async function act(key, fn) {
    setBusy(key)
    try { await fn() } catch (e) { toast(`저장에 실패했어요. 다시 시도해 주세요. (${e.message || e})`) } finally { setBusy('') }
  }
  const restore = (p) => act(String(p.id), async () => {
    const { restoreFromTrash } = await import('../lib/visibility.js')
    const r = await restoreFromTrash(p.id)
    toast(r.wasPublic ? `「${p.title}」을(를) 비공개 글로 복원했어요. 공개였던 글이라 필요하면 글에서 다시 공개로 바꿔 주세요` : `「${p.title}」을(를) 비공개 글로 복원했어요`)
  })
  const purge = (ids, label) => act(ids.length === 1 ? String(ids[0]) : 'all', async () => {
    const { purgeTrash } = await import('../lib/visibility.js')
    const n = await purgeTrash(ids)
    toast(label(n))
  })

  return (
    <Modal title={`휴지통 ${trash.length}`} onClose={onClose} wide footer={
      <>
        <button className="btn" onClick={onClose} aria-label="휴지통 닫기">닫기</button>
        <button className="btn primary danger" disabled={!trash.length || !!busy} onClick={() => setAsk({ kind: 'all' })} aria-label="휴지통 비우기">휴지통 비우기</button>
      </>
    }>
      <p className="trash-note">휴지통의 연구 일지는 삭제일로부터 {TRASH_DAYS}일 동안 보관된 후 자동으로 영구 삭제됩니다.</p>
      {!trash.length ? <p className="muted center">휴지통이 비어 있어요.</p> : (
        <ul className="trash-list">
          {trash.map((p) => {
            const b = leftBadge(p.deletedAt)
            const id = String(p.id)
            return (
              <li key={id} className="trash-item">
                <div className="trash-main">
                  <strong className="ellipsis">{p.title || '(제목 없음)'}</strong>
                  <div className="trash-meta">
                    {p.category && <span>{p.category}</span>}
                    {b.level !== 'unknown' && <span>삭제 {fmt(p.deletedAt)}</span>}
                    {p.wasPublic && <span className="badge-private">공개였던 글</span>}
                    <span className={`trash-left ${b.level}`}>{b.text}</span>
                  </div>
                </div>
                <div className="trash-actions">
                  <button className="btn" disabled={!!busy} onClick={() => restore(p)} aria-label={`${p.title} 복원`}>{busy === id ? '처리 중…' : '복원'}</button>
                  <button className="btn danger-outline" disabled={!!busy} onClick={() => setAsk({ kind: 'one', post: p })} aria-label={`${p.title} 영구 삭제`}>영구 삭제</button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
      {ask?.kind === 'one' && (
        <Confirm title="영구 삭제" danger okLabel="영구 삭제" onClose={() => setAsk(null)}
          onOk={() => { const p = ask.post; setAsk(null); purge([p.id], () => `「${p.title}」을(를) 영구 삭제했어요`) }}
          message={`「${ask.post.title}」을(를) 영구 삭제할까요? 사이트에서는 되돌릴 수 없어요. (비공개 저장소의 Git 기록에는 남아요)`} />
      )}
      {ask?.kind === 'all' && (
        <Confirm title="휴지통 비우기" danger okLabel="모두 영구 삭제" onClose={() => setAsk(null)}
          onOk={() => { setAsk(null); purge(trash.map((p) => p.id), (n) => `휴지통의 연구 일지 ${n}개를 영구 삭제했어요`) }}
          message={`휴지통의 연구 일지 ${trash.length}개를 모두 영구 삭제할까요? 사이트에서는 되돌릴 수 없어요.`} />
      )}
    </Modal>
  )
}
