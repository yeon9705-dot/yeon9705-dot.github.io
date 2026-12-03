// 왼쪽 아래 저장 상태 칩 + 저장 대기열 관리 (관리자만)
// - 관리자가 되면 비공개 글을 불러오고 대기열을 돌려요.
// - 저장 중: 「저장 중 (n)」, 실패: 「다시 시도 / 버리기」, 지난번에 끝내지 못한 저장: 「이어서 저장 / 버리기」.
// - 이 탭에서 저장이 끝나지 않았으면 창 닫기·새로고침 때 경고해요.
import { useEffect, useState } from 'react'
import { useAdmin } from '../lib/admin.js'
import { ensurePrivateLoaded } from '../lib/privateNotes.js'
import { useSaveQueue, kick, refresh, retry, discard, adopt, busyHere, TAB } from '../lib/saveQueue.js'
import Modal from './Modal.jsx'
import { runExpiryCheck } from './TrashModal.jsx'
import { useTrashQueue, trashBusy, retryFailed, discardFailed } from '../lib/trashQueue.js'

const titleOf = (it) => it.post?.title || it.postId

export default function SaveStatus() {
  const admin = useAdmin().status === 'admin'
  const q = useSaveQueue()
  const tq = useTrashQueue()
  const [conflicts, setConflicts] = useState(null) // 이어서 저장 전 「더 새로운 저장본」 확인
  const [checking, setChecking] = useState(false)

  useEffect(() => {
    if (!admin) return
    ensurePrivateLoaded().then((posts) => { if (posts) runExpiryCheck() }) // 휴지통 30일 자동 삭제 확인
    refresh().then(() => kick())
  }, [admin])

  useEffect(() => {
    const on = (e) => { if (busyHere() || trashBusy()) { e.preventDefault(); e.returnValue = '' } }
    window.addEventListener('beforeunload', on)
    return () => window.removeEventListener('beforeunload', on)
  }, [])

  if (!admin) return null
  const mine = q.items.filter((it) => it.owner === TAB)
  const failed = mine.find((it) => it.status === 'error')
  const active = mine.filter((it) => it.status === 'pending' || it.status === 'running')
  const orphans = q.orphans

  async function resume() {
    setChecking(true)
    try {
      const { latestVersions } = await import('../lib/visibility.js')
      const latest = await latestVersions(orphans.map((it) => it.postId))
      const newer = orphans.filter((it) => it.kind === 'save' && latest.get(it.postId) && String(latest.get(it.postId)) > String(it.post?.updatedAt || ''))
      if (newer.length) setConflicts(newer)
      else await adopt(orphans.map((it) => it.key))
    } finally {
      setChecking(false)
    }
  }

  // 휴지통 작업 알약: 「저장 중...」 → 「✓ 저장됨」(2초) → 사라짐
  const pill = tq.phase !== 'idle' && (
    <div className={`trash-pill${tq.phase === 'saved' ? ' done' : ''}`} role="status" aria-live="polite">
      {tq.phase === 'saving' ? <><span className="spinner" aria-hidden="true" />저장 중...</> : '✓ 저장됨'}
    </div>
  )
  // 휴지통 작업 실패 카드: 자동으로 다시 저장하지 않고 고르게 해요
  const tfail = tq.failed.length > 0 && (
    <div className="save-chip trash-fail" role="alert">
      <span className="save-chip-text error-text">저장 실패: {tq.failed.map((f) => `「${f.op.post?.title || f.op.id}」`).join(', ')} {tq.failed[0].error}</span>
      <button className="btn small" onClick={retryFailed} aria-label="휴지통 작업 다시 시도">다시 시도</button>
      <button className="btn small" onClick={discardFailed} aria-label="휴지통 작업 버리기">버리기</button>
    </div>
  )
  if (!failed && !active.length && !orphans.length && !conflicts) return (pill || tfail) ? <div className="save-stack">{pill}{tfail}</div> : null
  return (
    <>
      <div className="save-stack">
      {pill}
      {tfail}
      {(failed || active.length > 0 || orphans.length > 0) && <div className="save-chip" role="status" aria-live="polite">
        {failed ? (
          <>
            <span className="save-chip-text error-text">저장하지 못했어요: 「{titleOf(failed)}」 {failed.error}</span>
            <button className="btn small" onClick={() => retry(failed.key)} aria-label="저장 다시 시도">다시 시도</button>
            <button className="btn small" onClick={() => discard(failed.key)} aria-label="실패한 저장 버리기">버리기</button>
          </>
        ) : active.length ? (
          <span className="save-chip-text"><span className="spinner" aria-hidden="true" />저장 중 ({active.length}) 「{titleOf(active[0])}」</span>
        ) : null}
        {orphans.length > 0 && (
          <>
            <span className="save-chip-text">지난번에 끝내지 못한 저장 {orphans.length}개가 있어요</span>
            <button className="btn small primary" onClick={resume} disabled={checking} aria-label="이어서 저장">{checking ? '확인 중…' : '이어서 저장'}</button>
            <button className="btn small" onClick={() => discard(orphans.map((it) => it.key))} aria-label="끝내지 못한 저장 버리기">버리기</button>
          </>
        )}
      </div>}
      </div>
      {conflicts && (
        <Modal title="더 새로운 저장본이 있어요" onClose={() => setConflicts(null)} footer={
          <>
            <button className="btn" aria-label="새 저장본 유지하고 이 저장 버리기" onClick={async () => {
              await discard(conflicts.map((it) => it.key))
              await adopt(orphans.filter((it) => !conflicts.includes(it)).map((it) => it.key))
              setConflicts(null)
            }}>새 저장본 유지</button>
            <button className="btn primary" aria-label="덮어쓰기" onClick={async () => {
              await adopt(orphans.map((it) => it.key))
              setConflicts(null)
            }}>덮어쓰기</button>
          </>
        }>
          <p className="muted">아래 글은 이 저장 뒤에 다른 곳에서 더 나중에 저장됐어요. 이어서 저장하면 그 내용을 덮어써요.</p>
          <ul>{conflicts.map((it) => <li key={it.key}>{titleOf(it)}</li>)}</ul>
        </Modal>
      )}
    </>
  )
}
