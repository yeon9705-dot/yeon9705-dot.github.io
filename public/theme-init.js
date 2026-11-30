// 화면이 그려지기 전에 라이트/다크를 정해서 깜빡임을 막아요. (CSP 때문에 인라인 대신 파일로 둬요)
(function () {
  var t = null
  try { t = localStorage.getItem('theme') } catch (e) {}
  if (t !== 'light' && t !== 'dark') {
    t = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  }
  document.documentElement.setAttribute('data-theme', t)
})()
