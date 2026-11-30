import { useState } from 'react'
import { checkPrivateRepo } from '../lib/privateNotes.js'
import { PRIVATE_REPO } from '../lib/github.js'

// 비공개 글 저장소 상태 확인 (관리자 화면에서만 씀)
export default function PrivateRepoPanel() {
  const [st, setSt] = useState(null)
  const [busy, setBusy] = useState(false)
  async function check() {
    setBusy(true)
    setSt(await checkPrivateRepo())
    setBusy(false)
  }
  return (
    <div className="card">
      <h2 className="section-title">비공개 글 저장소</h2>
      <p className="muted small-text">비공개 연구 일지는 <code>{PRIVATE_REPO}</code> 저장소의 <code>private-posts.json</code>에만 저장돼요.</p>
      {st && <p className={st.ok ? 'ok-text' : 'error'} role="status">{st.message}</p>}
      <button className="btn" onClick={check} disabled={busy} aria-label="비공개 저장소 상태 확인">{busy ? '확인 중…' : '상태 확인'}</button>
    </div>
  )
}
