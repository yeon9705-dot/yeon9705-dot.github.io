// 다른 사이트의 iframe 안에 들어가 있으면 true (클릭재킹 방어용)
export function isFramed() {
  try {
    return window.self !== window.top
  } catch (e) {
    return true
  }
}

// 사용자가 입력한 링크는 http(s)만 허용해요. 아니면 null.
export function safeUrl(url) {
  if (url === undefined || url === null || String(url).trim() === '') return null
  try {
    const u = new URL(String(url), window.location.origin)
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : null
  } catch (e) {
    return null
  }
}

// 외부 링크에 붙이는 속성
export const EXTERNAL = { target: '_blank', rel: 'noopener noreferrer' }
