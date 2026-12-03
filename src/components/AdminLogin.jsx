import { useEffect, useRef, useState } from 'react'
import Modal from './Modal.jsx'
import { login, oauthEnabled, startDeviceLogin, waitDeviceLogin } from '../lib/admin.js'
import { PUBLIC_REPO, PRIVATE_REPO } from '../lib/github.js'
import { toast } from './ui.jsx'

export default function AdminLogin({ onClose }) {
  const [token, setToken] = useState('')
  const [remember, setRemember] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [device, setDevice] = useState(null) // GitHub 기기 로그인 코드 { user_code, verification_uri }
  const stop = useRef(null)
  useEffect(() => () => stop.current?.abort(), []) // 창을 닫으면 기다리기도 멈춰요

  async function githubLogin() {
    setErr('')
    setBusy(true)
    const d = await startDeviceLogin()
    if (!d.ok) { setBusy(false); setErr(d.message); return }
    setDevice(d)
    try { await navigator.clipboard.writeText(d.user_code) } catch (e) { /* 복사 못 해도 화면에 보여요 */ }
    window.open(d.verification_uri, '_blank', 'noopener,noreferrer')
    stop.current?.abort()
    stop.current = new AbortController()
    const r = await waitDeviceLogin(d, remember, stop.current.signal)
    if (r.cancelled) return
    setBusy(false)
    setDevice(null)
    if (r.ok) { toast('관리자로 로그인했어요'); onClose() } else setErr(r.message)
  }
  function cancelDevice() {
    stop.current?.abort()
    setDevice(null)
    setBusy(false)
  }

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
        {oauthEnabled() && (device ? (
          <div className="device-box" role="status" aria-live="polite">
            <p className="small-text">새 탭으로 열린 GitHub 화면에 이 코드를 넣고 승인해 주세요. (코드는 복사돼 있어요)</p>
            <strong className="device-code">{device.user_code}</strong>
            <p className="small-text muted"><span className="spinner" aria-hidden="true" /> 승인을 기다리고 있어요… 이 창에 직접 뜬 코드만 넣으세요.</p>
            <div className="modal-foot inline">
              <a className="btn" href={device.verification_uri} target="_blank" rel="noopener noreferrer" aria-label="GitHub 코드 입력 화면 다시 열기">GitHub 화면 열기</a>
              <button type="button" className="btn" onClick={cancelDevice} aria-label="GitHub 로그인 취소">취소</button>
            </div>
          </div>
        ) : (
          <>
            <button type="button" className="btn primary block" disabled={busy} onClick={githubLogin} aria-label="GitHub로 로그인">
              GitHub로 로그인
            </button>
            <p className="login-or muted small-text">또는 토큰을 직접 넣기</p>
          </>
        ))}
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
