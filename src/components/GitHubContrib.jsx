// GitHub 잔디 (공개 API, 토큰 없음). sessionStorage에 1시간 캐시.
// 툴팁은 body로 띄우고 화면 밖으로 나가지 않게 위치를 보정해요. 칸을 누르면 툴팁이 고정돼요.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { SITE } from '../config.js'

const URL_ = `https://github-contributions-api.jogruber.de/v4/${SITE.githubId}?y=last`
const KEY = `gh-contrib:${SITE.githubId}`
const HOUR = 3600000

async function loadContrib() {
  try {
    const c = JSON.parse(sessionStorage.getItem(KEY) || 'null')
    if (c && Date.now() - c.at < HOUR) return c.data
  } catch (e) { /* 캐시를 못 쓰면 새로 받음 */ }
  const res = await fetch(URL_)
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const data = await res.json()
  try { sessionStorage.setItem(KEY, JSON.stringify({ at: Date.now(), data })) } catch (e) { /* 무시 */ }
  return data
}

function toWeeks(days) {
  const weeks = []
  let w = []
  const first = days.length ? new Date(days[0].date).getDay() : 0
  for (let i = 0; i < first; i++) w.push(null) // 첫 주 앞 빈칸 (일요일 시작)
  days.forEach((d) => {
    w.push(d)
    if (w.length === 7) {
      weeks.push(w)
      w = []
    }
  })
  if (w.length) weeks.push(w)
  return weeks
}

function Tooltip({ tip }) {
  const ref = useRef(null)
  const [pos, setPos] = useState({ left: -9999, top: -9999 })
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const r = tip.rect
    const w = el.offsetWidth
    const h = el.offsetHeight
    let left = r.left + r.width / 2 - w / 2
    left = Math.max(8, Math.min(left, window.innerWidth - w - 8))
    let top = r.top - h - 8
    if (top < 8) top = r.bottom + 8
    setPos({ left, top })
  }, [tip])
  return createPortal(
    <div ref={ref} className="contrib-tip" role="tooltip" style={pos}>
      <strong>{tip.d.count}회</strong> · {tip.d.date}
    </div>,
    document.body,
  )
}

export default function GitHubContrib() {
  const [st, setSt] = useState({ status: 'loading', data: null })
  const [tip, setTip] = useState(null) // { d, rect, pinned }

  useEffect(() => {
    let alive = true
    loadContrib()
      .then((data) => alive && setSt({ status: 'ok', data }))
      .catch(() => alive && setSt({ status: 'error', data: null }))
    return () => { alive = false }
  }, [])

  useEffect(() => {
    if (!tip?.pinned) return
    const close = (e) => { if (!e.target.closest?.('.contrib-cell')) setTip(null) }
    const onKey = (e) => { if (e.key === 'Escape') setTip(null) }
    document.addEventListener('click', close)
    document.addEventListener('keydown', onKey)
    window.addEventListener('scroll', () => setTip(null), { once: true })
    return () => {
      document.removeEventListener('click', close)
      document.removeEventListener('keydown', onKey)
    }
  }, [tip?.pinned])

  if (st.status === 'loading') return <p className="empty">GitHub 기록을 불러오고 있어요.</p>
  if (st.status === 'error') return <p className="empty">GitHub 기록을 불러오지 못했어요.</p>

  const days = st.data?.contributions || []
  const total = days.reduce((s, d) => s + (d.count || 0), 0)
  const weeks = toWeeks(days)
  const show = (d, e, pinned) => setTip({ d, rect: e.currentTarget.getBoundingClientRect(), pinned })

  return (
    <div>
      <p className="contrib-total">지난 1년 기여 <strong>{total.toLocaleString()}</strong>회</p>
      <div className="contrib-scroll">
        <div className="contrib-grid">
          {weeks.map((w, i) => (
            <div className="contrib-week" key={i}>
              {w.map((d, j) =>
                d ? (
                  <button
                    key={j}
                    className={`contrib-cell lv${d.level}`}
                    aria-label={`${d.date} 기여 ${d.count}회`}
                    onMouseEnter={(e) => !tip?.pinned && show(d, e, false)}
                    onMouseLeave={() => !tip?.pinned && setTip(null)}
                    onClick={(e) => show(d, e, true)}
                  />
                ) : (
                  <span key={j} className="contrib-cell empty-cell" />
                ),
              )}
            </div>
          ))}
        </div>
      </div>
      {tip && <Tooltip tip={tip} />}
    </div>
  )
}
