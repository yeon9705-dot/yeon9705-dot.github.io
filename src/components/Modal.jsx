import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { Icon } from './ui.jsx'

// 가운데 뜨는 창. Esc·바깥 클릭으로 닫혀요.
export default function Modal({ title, onClose, children, footer, wide }) {
  const box = useRef(null)
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    const first = box.current?.querySelector('input, textarea, select, button.primary')
    first?.focus()
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])
  return createPortal(
    <div className="modal-back" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className={`modal${wide ? ' wide' : ''}`} role="dialog" aria-modal="true" aria-label={title} ref={box}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="icon-btn plain" onClick={onClose} aria-label="닫기"><Icon name="x" /></button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}

// 확인 창 (삭제 등)
export function Confirm({ title, message, okLabel = '확인', cancelLabel = '취소', onCancel, danger, busy, onOk, onClose }) {
  return (
    <Modal title={title} onClose={onClose} footer={
      <>
        <button className="btn" onClick={onCancel || onClose} aria-label={cancelLabel}>{cancelLabel}</button>
        <button className={`btn primary${danger ? ' danger' : ''}`} onClick={onOk} disabled={busy} aria-label={okLabel}>{busy ? '처리 중…' : okLabel}</button>
      </>
    }>
      <p className="muted">{message}</p>
    </Modal>
  )
}
