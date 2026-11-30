// 사진 확대 보기
// - 원본 픽셀 기준으로 width/height를 직접 지정해요(transform: scale 금지 → 흐려지지 않음).
// - 화면 맞춤 ↔ 1:1, 슬라이더 25~400%, 휠(커서 기준), 드래그 이동, 키 + - 0 1 Esc, ← → 로 글 안 사진 순환.
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Icon } from './ui.jsx'

const MIN = 0.25
const MAX = 4
const clamp = (v) => Math.min(MAX, Math.max(MIN, v))

export default function Lightbox({ images, index, onClose, onIndex }) {
  const src = images[index]
  const [nat, setNat] = useState(null) // { w, h }
  const [scale, setScale] = useState(1)
  const [off, setOff] = useState({ x: 0, y: 0 })
  const stage = useRef(null)
  const drag = useRef(null)

  const fitScale = useCallback(() => {
    if (!nat || !stage.current) return 1
    const r = stage.current.getBoundingClientRect()
    return Math.min(1, (r.width - 48) / nat.w, (r.height - 48) / nat.h)
  }, [nat])

  const fit = useCallback(() => {
    setScale(clamp(fitScale()))
    setOff({ x: 0, y: 0 })
  }, [fitScale])

  // 사진이 바뀌면 원본 크기를 읽고 화면 맞춤으로 초기화
  useEffect(() => {
    setNat(null)
    const im = new Image()
    im.onload = () => setNat({ w: im.naturalWidth, h: im.naturalHeight })
    im.src = src
  }, [src])
  useEffect(() => { if (nat) fit() }, [nat, fit])

  // 커서(또는 화면 가운데)를 기준으로 확대
  const zoomTo = useCallback((next, cx, cy) => {
    setScale((s) => {
      const s2 = clamp(next(s))
      if (stage.current && cx !== undefined) {
        const r = stage.current.getBoundingClientRect()
        const px = cx - (r.left + r.width / 2)
        const py = cy - (r.top + r.height / 2)
        setOff((o) => ({ x: px - (px - o.x) * (s2 / s), y: py - (py - o.y) * (s2 / s) }))
      } else {
        setOff((o) => ({ x: o.x * (s2 / s), y: o.y * (s2 / s) }))
      }
      return s2
    })
  }, [])

  const go = useCallback((d) => {
    if (images.length < 2) return
    onIndex((index + d + images.length) % images.length)
  }, [images.length, index, onIndex])

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
      else if (e.key === '+' || e.key === '=') zoomTo((s) => s * 1.25)
      else if (e.key === '-') zoomTo((s) => s / 1.25)
      else if (e.key === '0') fit()
      else if (e.key === '1') { setScale(1); setOff({ x: 0, y: 0 }) }
      else if (e.key === 'ArrowLeft') go(-1)
      else if (e.key === 'ArrowRight') go(1)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [onClose, zoomTo, fit, go])

  // 휠은 passive가 아니어야 페이지 스크롤을 막을 수 있어요.
  useEffect(() => {
    const el = stage.current
    if (!el) return
    const onWheel = (e) => {
      e.preventDefault()
      const f = Math.exp(-e.deltaY * 0.0015)
      zoomTo((s) => s * f, e.clientX, e.clientY)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [zoomTo])

  const onDown = (e) => {
    if (e.button !== 0) return
    drag.current = { x: e.clientX, y: e.clientY, ox: off.x, oy: off.y, moved: false }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const onMove = (e) => {
    const d = drag.current
    if (!d) return
    const dx = e.clientX - d.x
    const dy = e.clientY - d.y
    if (Math.abs(dx) + Math.abs(dy) > 3) d.moved = true
    setOff({ x: d.ox + dx, y: d.oy + dy })
  }
  const onUp = (e) => {
    const d = drag.current
    drag.current = null
    // 빈 곳을 클릭(끌지 않음)하면 닫기
    if (d && !d.moved && e.target === stage.current) onClose()
  }

  const w = nat ? Math.round(nat.w * scale) : 0
  const h = nat ? Math.round(nat.h * scale) : 0
  const isOne = Math.abs(scale - 1) < 0.001

  return createPortal(
    <div className="lightbox" role="dialog" aria-modal="true" aria-label="사진 확대 보기">
      <div className="lb-bar">
        <span className="lb-count">{index + 1} / {images.length}</span>
        <button className="lb-btn" onClick={() => (isOne ? fit() : (setScale(1), setOff({ x: 0, y: 0 })))} aria-label={isOne ? '화면에 맞추기' : '원본 크기(1:1)로 보기'}>
          {isOne ? '화면 맞춤' : '1:1'}
        </button>
        <input type="range" min="25" max="400" step="1" value={Math.round(scale * 100)} aria-label="확대 비율"
          onChange={(e) => zoomTo(() => Number(e.target.value) / 100)} />
        <span className="lb-pct">{Math.round(scale * 100)}%</span>
        <button className="lb-btn" onClick={onClose} aria-label="닫기"><Icon name="x" /></button>
      </div>
      <div className="lb-stage" ref={stage} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp}>
        {nat && (
          <img src={src} alt="" draggable={false} className="lb-img"
            style={{ width: w, height: h, left: `calc(50% + ${off.x}px - ${w / 2}px)`, top: `calc(50% + ${off.y}px - ${h / 2}px)` }} />
        )}
      </div>
      {images.length > 1 && (
        <>
          <button className="lb-nav left" onClick={() => go(-1)} aria-label="이전 사진"><Icon name="left" size={24} /></button>
          <button className="lb-nav right" onClick={() => go(1)} aria-label="다음 사진"><Icon name="right" size={24} /></button>
        </>
      )}
    </div>,
    document.body,
  )
}
