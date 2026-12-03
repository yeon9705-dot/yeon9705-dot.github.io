import { useState } from 'react'
import Modal from './Modal.jsx'
import { login, oauthEnabled, startOAuth } from '../lib/admin.js'
import { PUBLIC_REPO, PRIVATE_REPO } from '../lib/github.js'
import { toast } from './ui.jsx'

export default function AdminLogin({ onClose }) {
  const [token, setToken] = useState('')
  const [remember, setRemember] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setErr('')
    const r = await login(token, remember)
    setBusy(false)
    if (r.ok) {
      setToken('')
      toast('관리자로 로그인했어요')
      onClose()
    } else setErr(r.message)
  }

  return (
    <Modal title="관리자 로그인" onClose={onClose}>
      <form onSubmit={submit} className="form">
        {oauthEnabled() && (
          <>
            <button type="button" className="btn primary block" disabled={busy} onClick={() => { setBusy(true); startOAuth(remember).catch(() => { setBusy(false); setErr('로그인을 시작하지 못했어요.') }) }} aria-label="GitHub로 로그인">
              GitHub로 로그인
            </button>
            <p className="login-or muted small-text">또는 토큰을 직접 넣기</p>
          </>
        )}
        <p className="muted small-text">
          GitHub Fine-grained 토큰을 넣어 주세요. 저장소는 <code>{PUBLIC_REPO}</code>와 <code>{PRIVATE_REPO}</code> 두 개만,
          권한은 Contents 읽기·쓰기만 주면 돼요. 토큰은 이 브라우저에만 남고 어디에도 보내지 않아요(GitHub 확인 요청 제외).
        </p>
        <label className="field">
          <span>토큰</span>
          <input type="password" autoComplete="off" value={token} onChange={(e) => { setToken(e.target.value); setErr('') }} placeholder="github_pat_…" aria-label="GitHub 토큰" />
        </label>
        <label className="check">
          <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
          <span>이 브라우저에 로그인 유지 (끄면 탭을 닫을 때 로그아웃돼요)</span>
        </label>
        {err && <p className="error" role="alert">{err}</p>}
        <div className="modal-foot inline">
          <button type="button" className="btn" onClick={onClose} aria-label="취소">취소</button>
          <button type="submit" className="btn primary" disabled={busy} aria-label="로그인">{busy ? '확인 중…' : '로그인'}</button>
        </div>
      </form>
    </Modal>
  )
}
