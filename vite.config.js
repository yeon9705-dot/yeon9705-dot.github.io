import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { existsSync } from 'node:fs'

// 빌드 결과에만 CSP meta를 넣어요. (개발 서버에는 넣지 않아요)
// connect-src는 실제로 쓰는 주소만 적어요. 기능이 늘면 여기에 추가해요.
const CSP = [
  "default-src 'self'",
  // Google 연결(관리자가 버튼을 누를 때만 불러옴): Identity Services 스크립트와 그 iframe
  "script-src 'self' https://accounts.google.com/gsi/client",
  "frame-src https://accounts.google.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "img-src 'self' data: blob: https:",
  // 글 본문의 style 속성(사진 폭, 글자색, 정렬)과 수식 배치에 필요해요. 스크립트는 여전히 막혀요.
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  // 논문 레이더(시트 gviz·Sheets API)와 구글 캘린더 API
  "connect-src 'self' https://github-contributions-api.jogruber.de https://api.github.com https://nurungji-auth.yeon9705.workers.dev https://docs.google.com https://sheets.googleapis.com https://www.googleapis.com https://accounts.google.com",
].join('; ')

function cspPlugin() {
  return {
    name: 'inject-csp',
    apply: 'build',
    transformIndexHtml(html) {
      return html.replace('<head>', `<head>\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`)
    },
  }
}

// 개발 서버에서만: public/test.local/mockGithub.js(시험용 가짜 GitHub, 저장소에 올리지 않음)가 있으면
// 앱보다 먼저 불러요. 새로고침·두 탭 시험에 필요해요. 빌드에는 들어가지 않아요.
function devMockPlugin() {
  return {
    name: 'dev-mock-github',
    apply: 'serve',
    transformIndexHtml(html) {
      if (!existsSync('public/test.local/mockGithub.js')) return html
      return html.replace('<head>', '<head>\n    <script src="/test.local/mockGithub.js"></script>')
    },
  }
}

export default defineConfig({
  base: '/',
  plugins: [react(), cspPlugin(), devMockPlugin()],
})
