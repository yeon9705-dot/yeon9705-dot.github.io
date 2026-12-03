import React from 'react'
import { createRoot } from 'react-dom/client'
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css'
import '@fontsource/stix-two-text/400.css'
import '@fontsource/stix-two-text/400-italic.css'
import './styles.css'
import App from './App.jsx'
import { isFramed } from './security.js'
import { restore } from './lib/admin.js'

const root = document.getElementById('root')
if (isFramed()) {
  // 다른 사이트 안에서는 화면을 그리지 않아요.
  root.textContent = ''
} else {
  restore() // 저장된 관리자 토큰이 있으면 다시 확인
  createRoot(root).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  )
}
