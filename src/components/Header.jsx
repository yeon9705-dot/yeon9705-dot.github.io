import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { SITE, NAV } from '../config.js'
import { Icon } from './ui.jsx'

function useTheme() {
  const [theme, setTheme] = useState(() => document.documentElement.getAttribute('data-theme') || 'light')
  useEffect(() => {
    // 직접 고른 적이 없으면 시스템 설정 변화를 따라가요.
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = (e) => {
      let saved = null
      try { saved = localStorage.getItem('theme') } catch (err) { /* 저장소를 못 쓰면 시스템만 따라감 */ }
      if (!saved) apply(e.matches ? 'dark' : 'light', false)
    }
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  function apply(t, remember = true) {
    document.documentElement.setAttribute('data-theme', t)
    if (remember) {
      try { localStorage.setItem('theme', t) } catch (err) { /* 무시 */ }
    }
    setTheme(t)
  }
  return [theme, () => apply(theme === 'dark' ? 'light' : 'dark')]
}

export default function Header() {
  const [theme, toggle] = useTheme()
  const [notice, setNotice] = useState(false)
  const navRef = useRef(null)
  const { pathname } = useLocation()

  // 모바일 가로 스크롤 메뉴에서 현재 탭이 보이게 해요.
  useEffect(() => {
    const active = navRef.current?.querySelector('.nav-link.active')
    active?.scrollIntoView({ block: 'nearest', inline: 'center' })
  }, [pathname])

  return (
    <header className="header">
      <div className="header-inner">
        <Link to="/" className="logo" aria-label={`${SITE.name} 홈으로`}>{SITE.name}</Link>
        <nav className="nav" ref={navRef} aria-label="주 메뉴">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className="nav-link">{n.label}</NavLink>
          ))}
        </nav>
        <div className="header-actions">
          <button className="icon-btn" onClick={toggle} aria-label={theme === 'dark' ? '라이트 모드로 바꾸기' : '다크 모드로 바꾸기'}>
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
          </button>
          <button className="admin-btn" onClick={() => setNotice((v) => !v)} aria-label="관리자 로그인">
            <Icon name="lock" size={15} /> Admin
          </button>
        </div>
      </div>
      {notice && (
        <div className="header-notice" role="status">관리자 로그인은 아직 준비 중이에요.</div>
      )}
    </header>
  )
}
