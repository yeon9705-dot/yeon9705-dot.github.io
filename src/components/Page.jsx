import { useEffect } from 'react'
import { SITE } from '../config.js'

// 페이지 공통 틀: 제목 + 카드. 탭 제목도 맞춰 줘요.
export default function Page({ title, children, wide }) {
  useEffect(() => {
    document.title = title ? `${title} · ${SITE.name}` : SITE.name
  }, [title])
  return (
    <section className={`page${wide ? ' page-wide' : ''}`}>
      {title && <h1 className="page-title">{title}</h1>}
      {children}
    </section>
  )
}

export function Card({ children, className = '' }) {
  return <div className={`card ${className}`}>{children}</div>
}

export function Empty({ children }) {
  return <p className="empty">{children}</p>
}
