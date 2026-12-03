// 「GitHub로 로그인」 중계 Worker (Cloudflare Workers) — GitHub 기기 로그인(device flow)
// 기기 로그인은 Client Secret이 필요 없어요. 다만 GitHub의 두 주소가 브라우저 요청(CORS)을 받지 않아서 그 두 번만 여기서 대신 보내요.
// 이 Worker는 비밀을 갖고 있지 않고, 토큰을 저장하지 않아요.
//
//  POST /device/start  → GitHub에 기기 코드 요청 → { user_code, verification_uri, device_code, interval, expires_in }
//  POST /device/poll   { device_code } → 아직이면 { pending: true, interval }, 끝나면 허용 계정일 때만 { token }
//
// 설정 (wrangler.toml [vars]): GITHUB_CLIENT_ID, ALLOWED_LOGIN, ALLOWED_ORIGINS(쉼표로 구분)

const UA = 'nurungji-auth'
const allowedOrigins = (env) => String(env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean)

function cors(env, req) {
  const o = req.headers.get('Origin') || ''
  return allowedOrigins(env).includes(o) ? o : null
}
function reply(origin, status, body) {
  const h = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', Vary: 'Origin' }
  if (origin) Object.assign(h, { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '600' })
  return new Response(body == null ? null : JSON.stringify(body), { status, headers: h })
}

async function postForm(url, params) {
  const r = await fetch(url, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': UA },
    body: new URLSearchParams(params),
  })
  return r.json().catch(() => ({}))
}

async function start(env, origin) {
  const d = await postForm('https://github.com/login/device/code', { client_id: env.GITHUB_CLIENT_ID })
  if (!d.device_code) return reply(origin, 502, { error: d.error || 'start_failed' })
  return reply(origin, 200, {
    device_code: d.device_code, user_code: d.user_code, verification_uri: d.verification_uri,
    interval: d.interval || 5, expires_in: d.expires_in || 900,
  })
}

async function poll(env, origin, req) {
  let body = {}
  try { body = await req.json() } catch (e) { /* 아래에서 거부 */ }
  const code = String(body.device_code || '')
  if (!/^[A-Za-z0-9_-]{10,100}$/.test(code)) return reply(origin, 400, { error: 'bad_request' })
  const t = await postForm('https://github.com/login/oauth/access_token', {
    client_id: env.GITHUB_CLIENT_ID, device_code: code, grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
  })
  if (t.error === 'authorization_pending') return reply(origin, 200, { pending: true })
  if (t.error === 'slow_down') return reply(origin, 200, { pending: true, interval: t.interval })
  if (!t.access_token) return reply(origin, 200, { error: t.error || 'failed' }) // expired_token, access_denied 등
  const ur = await fetch('https://api.github.com/user', { headers: { Authorization: `Bearer ${t.access_token}`, Accept: 'application/vnd.github+json', 'User-Agent': UA } })
  const user = ur.ok ? await ur.json().catch(() => ({})) : {}
  if (!env.ALLOWED_LOGIN || String(user.login || '').toLowerCase() !== String(env.ALLOWED_LOGIN).toLowerCase()) {
    return reply(origin, 200, { error: 'account' }) // 허용되지 않은 계정의 토큰은 돌려주지 않아요
  }
  return reply(origin, 200, { token: t.access_token })
}

export default {
  async fetch(req, env) {
    const origin = cors(env, req)
    const { pathname } = new URL(req.url)
    if (!origin) return reply(null, 403, { error: 'origin' }) // 이 사이트에서 온 요청만
    if (req.method === 'OPTIONS') return reply(origin, 204, null)
    if (req.method !== 'POST') return reply(origin, 405, { error: 'method' })
    if (!env.GITHUB_CLIENT_ID) return reply(origin, 500, { error: 'config' })
    if (pathname === '/device/start') return start(env, origin)
    if (pathname === '/device/poll') return poll(env, origin, req)
    return reply(origin, 404, { error: 'not_found' })
  },
}
