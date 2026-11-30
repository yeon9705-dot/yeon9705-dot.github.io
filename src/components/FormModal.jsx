import { useState } from 'react'
import Modal from './Modal.jsx'

// 필드 정의대로 그리는 입력 창.
// fields: [{ name, label, type: 'text'|'textarea'|'number'|'date'|'select'|'checkbox', options?: [[value,label]], hint?, required? }]
export default function FormModal({ title, fields, initial, onSubmit, onClose, wide }) {
  const [v, setV] = useState(() => ({ ...initial }))
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const set = (k, x) => { setV((o) => ({ ...o, [k]: x })); setErr('') }

  async function submit(e) {
    e.preventDefault()
    const miss = fields.find((f) => f.required && !String(v[f.name] ?? '').trim())
    if (miss) { setErr(`「${miss.label}」을(를) 입력해 주세요.`); return }
    setBusy(true)
    try {
      await onSubmit(v)
    } catch (ex) {
      setErr(ex.message || '저장하지 못했어요.')
      setBusy(false)
    }
  }

  return (
    <Modal title={title} onClose={onClose} wide={wide}>
      <form className="form" onSubmit={submit}>
        {fields.map((f) => (
          f.type === 'checkbox' ? (
            <label key={f.name} className="check">
              <input type="checkbox" checked={!!v[f.name]} onChange={(e) => set(f.name, e.target.checked)} />
              <span>{f.label}</span>
            </label>
          ) : (
            <label key={f.name} className="field">
              <span>{f.label}{f.required && ' *'}</span>
              {f.type === 'textarea' ? (
                <textarea rows={f.rows || 3} value={v[f.name] ?? ''} onChange={(e) => set(f.name, e.target.value)} aria-label={f.label} />
              ) : f.type === 'select' ? (
                <select value={v[f.name] ?? ''} onChange={(e) => set(f.name, e.target.value)} aria-label={f.label}>
                  {f.options.map(([val, lab]) => <option key={val} value={val}>{lab}</option>)}
                </select>
              ) : (
                <input type={f.type || 'text'} value={v[f.name] ?? ''} onChange={(e) => set(f.name, e.target.value)} aria-label={f.label} />
              )}
              {f.hint && <small className="hint">{f.hint}</small>}
            </label>
          )
        ))}
        {err && <p className="error" role="alert">{err}</p>}
        <div className="modal-foot inline">
          <button type="button" className="btn" onClick={onClose} aria-label="취소">취소</button>
          <button type="submit" className="btn primary" disabled={busy} aria-label="저장">{busy ? '저장 중…' : '저장'}</button>
        </div>
      </form>
    </Modal>
  )
}
