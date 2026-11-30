// 글 목차: 화면 하단 정중앙에 고정된 알약(목차 + 현재 섹션명).
// 마우스를 올리면(터치는 탭) 카드가 위로 펼쳐지고, 벗어나면 150ms 뒤 닫혀요. Esc·바깥 클릭으로도 닫혀요.
import { useEffect, useRef, useState } from 'react'
import { Icon } from './ui.jsx'

export default function Toc({ headings }) {
  const [open, setOpen] = useState(false)
  const [cur, setCur] = useState(-1)
  const timer = useRef(null)
  const box = useRef(null)

  useEffect(() => {
    const on = () => {
      let k = -1
      headings.forEach((h, i) => {
        const el = document.getElementById(h.id)
        if (el && el.getBoundingClientRect().top < 120) k = i
      })
      setCur(k)
    }
    on()
    window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [headings])

  useEffect(() => {
    if (!open) return
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false) }
    const onDown = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false) }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onDown)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onDown)
    }
  }, [open])

  if (!headings.length) return null
  const enter = (e) => {
    if (e.pointerType === 'touch') return
    clearTimeout(timer.current)
    setOpen(true)
  }
  const leave = (e) => {
    if (e.pointerType === 'touch') return
    timer.current = setTimeout(() => setOpen(false), 150)
  }
  const goto = (id) => {
    const el = document.getElementById(id)
    if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 76, behavior: 'smooth' })
    setOpen(false)
  }

  return (
    <div className="toc" ref={box} onPointerEnter={enter} onPointerLeave={leave}>
      {open && (
        <div className="toc-card" role="navigation" aria-label="목차">
          <ul>
            {headings.map((h, i) => (
              <li key={h.id} className={`lv-${h.level}${i === cur ? ' current' : ''}`}>
                <button onClick={() => goto(h.id)} aria-label={`${h.text}로 이동`}>{h.text}</button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <button className="toc-pill" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-label="목차 열기">
        <Icon name="list" size={16} /> 목차
        {cur >= 0 && <span className="toc-current">{headings[cur].text}</span>}
      </button>
    </div>
  )
}
