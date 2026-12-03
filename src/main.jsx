import React from 'react'
import { createRoot } from 'react-dom/client'
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css'
import '@fontsource/stix-two-text/400.css'
import '@fontsource/stix-two-text/400-italic.css'
import './styles.css'
import App from './App.jsx'
import { isFramed } from './security.js'
import { restore, finishOAuth } from './lib/admin.js'
import { toast } from './components/ui.jsx'

const root = document.getElementById('root')
if (isFramed()) {
  // 다른 사이트 안에서는 화면을 그리지 않아요.
  root.textContent = ''
} else {
  const back = finishOAuth() // 「GitHub로 로그인」에서 돌아왔으면 주소창의 토큰을 지우고 확인
  // 알림은 화면이 다 뜬 뒤에 (그 전에 띄우면 보이기 전에 사라질 수 있어요)
  const show = (m) => (document.readyState === 'complete' ? toast(m) : window.addEventListener('load', () => toast(m), { once: true }))
  if (back) back.done.then((r) => show(r.ok ? '관리자로 로그인했어요' : r.message))
  else restore() // 저장된 관리자 토큰이 있으면 다시 확인
  createRoot(root).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  )
}
