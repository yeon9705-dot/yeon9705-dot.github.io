// 「GitHub로 로그인」 중계 Worker (Cloudflare Workers)
// GitHub는 로그인 마지막 단계(code → 토큰 교환)에 Client Secret이 필요하고, 그 요청을 브라우저에서 받지 않아요.
// 그 한 단계만 여기서 해요. Secret은 이 Worker에만 있고, 토큰은 저장하지 않아요.
//
//  GET /login?redirect=<사이트 주소>&n=<브라우저 nonce의 SHA-256>
//    → redirect가 허용 목록에 있으면 GitHub 로그인 화면으로 보냄. state = 서명한 {redirect, n, 만료(10분)}
//  GET /callback?code&state   (GitHub가 돌려보냄)
//    → state 서명·만료 확인 → code를 토큰으로 교환 → 허용된 계정인지 확인
//    → <redirect>#gh_token=…&gh_n=…  (실패면 #gh_error=…). 사이트는 주소창에서 즉시 지우고 nonce를 확인해요.
//
// 설정 (wrangler.toml [vars]): GITHUB_CLIENT_ID, ALLOWED_LOGIN, ALLOWED_REDIRECTS(쉼표로 구분)
// 비밀 (wrangler secret): GITHUB_CLIENT_SECRET

const STATE_TTL = 10 * 60 * 1000
const enc = new TextEncoder()

const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const unb64url = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))

// state 서명 키: Client Secret에서 HKDF로 따로 뽑아요 (비밀을 하나만 관리하려고)
async function stateKey(env) {
  const base = await crypto.subtle.importKey('raw', enc.encode(env.GITHUB_CLIENT_SECRET), 'HKDF', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: enc.encode('nurungji-auth'), info: enc.encode('state-v1') },
    base, { name: 'HMAC', hash: 'SHA-256', length: 256 }, false, ['sign', 'verify'],
  )
}

async function signState(env, data) {
  const body = b64url(enc.encode(JSON.stringify(data)))
  const sig = await crypto.subtle.sign('HMAC', await stateKey(env), enc.encode(body))
  return `${body}.${b64url(sig)}`
}

// 서명이 맞고 만료 전이면 내용을, 아니면 null
async function readState(env, state, now = Date.now()) {
  const m = /^([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/.exec(state || '')
  if (!m) return null
  let ok = false
  try { ok = await crypto.subtle.verify('HMAC', await stateKey(env), unb64url(m[2]), enc.encode(m[1])) } catch (e) { return null }
  if (!ok) return null
  try {
    const d = JSON.parse(new TextDecoder().decode(unb64url(m[1])))
    if (!(typeof d.e === 'number' && d.e > now)) return null
    return d
  } catch (e) {
    return null
  }
}

const allowed = (env) => String(env.ALLOWED_REDIRECTS || '').split(',').map((s) => s.trim()).filter(Boolean)

const HEADERS = { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff' }
const text = (status, msg) => new Response(msg, { status, headers: { ...HEADERS, 'Content-Type': 'text/plain; charset=utf-8' } })
const go = (url) => new Response(null, { status: 302, headers: { ...HEADERS, Location: url } })
const back = (redirect, params) => go(`${redirect}#${new URLSearchParams(params)}`)

async function login(req, env) {
  const u = new URL(req.url)
  const redirect = u.searchParams.get('redirect') || ''
  const n = u.searchParams.get('n') || ''
  if (!allowed(env).includes(redirect)) return text(400, '허용되지 않은 주소예요.')
  if (!/^[A-Za-z0-9_-]{43}$/.test(n)) return text(400, '로그인 요청이 올바르지 않아요.')
  const state = await signState(env, { r: redirect, n, e: Date.now() + STATE_TTL })
  const q = new URLSearchParams({ client_id: env.GITHUB_CLIENT_ID, redirect_uri: `${u.origin}/callback`, state })
  return go(`https://github.com/login/oauth/authorize?${q}`)
}

async function revoke(env, token) {
  try {
    await fetch(`https://api.github.com/applications/${env.GITHUB_CLIENT_ID}/token`, {
      method: 'DELETE',
      headers: {
        Authorization: `Basic ${btoa(`${env.GITHUB_CLIENT_ID}:${env.GITHUB_CLIENT_SECRET}`)}`,
        Accept: 'application/vnd.github+json', 'User-Agent': 'nurungji-auth', 'Content-Type': 'application/json',
      },
      body: JSON.stringify({ access_token: token }),
    })
  } catch (e) { /* 실패해도 토큰은 사이트로 가지 않아요 */ }
}

async function callback(req, env) {
  const u = new URL(req.url)
  const st = await readState(env, u.searchParams.get('state'))
  if (!st || !allowed(env).includes(st.r)) return text(400, '로그인 요청이 만료됐거나 올바르지 않아요. 사이트에서 다시 시도해 주세요.')
  if (u.searchParams.get('error')) return back(st.r, { gh_error: 'denied' })
  const code = u.searchParams.get('code')
  if (!code) return back(st.r, { gh_error: 'nocode' })

  const tr = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'User-Agent': 'nurungji-auth' },
    body: JSON.stringify({ client_id: env.GITHUB_CLIENT_ID, client_secret: env.GITHUB_CLIENT_SECRET, code, redirect_uri: `${u.origin}/callback` }),
  })
  const tj = tr.ok ? await tr.json().catch(() => ({})) : {}
  const token = tj.access_token
  if (!token) return back(st.r, { gh_error: 'exchange' })

  const ur = await fetch('https://api.github.com/user', {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'nurungji-auth' },
  })
  const user = ur.ok ? await ur.json().catch(() => ({})) : {}
  if (String(user.login || '').toLowerCase() !== String(env.ALLOWED_LOGIN || '').toLowerCase() || !env.ALLOWED_LOGIN) {
    await revoke(env, token) // 허용되지 않은 계정의 토큰은 바로 폐기
    return back(st.r, { gh_error: 'account' })
  }
  return back(st.r, { gh_token: token, gh_n: st.n })
}

export default {
  async fetch(req, env) {
    if (req.method !== 'GET') return text(405, 'GET만 받아요.')
    if (!env.GITHUB_CLIENT_ID || !env.GITHUB_CLIENT_SECRET) return text(500, 'Worker 설정이 끝나지 않았어요.')
    const { pathname } = new URL(req.url)
    if (pathname === '/login') return login(req, env)
    if (pathname === '/callback') return callback(req, env)
    return text(404, '없는 주소예요.')
  },
}

// 시험용
export const _test = { signState, readState }
