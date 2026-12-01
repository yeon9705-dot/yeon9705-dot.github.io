import { Link } from 'react-router-dom'
import Page from '../components/Page.jsx'
import GitHubContrib from '../components/GitHubContrib.jsx'
import { useSiteData } from '../lib/siteData.js'
import { usePosts } from '../lib/store.js'
import { listPosts, sortPosts, thumbnail, formatDate } from '../lib/posts.js'
import { useAdmin } from '../lib/admin.js'
import { thisWeek, eventsOn, upcoming, dday, typeOf, sameDay, today } from '../lib/events.js'
import { safeUrl, EXTERNAL } from '../security.js'
import { latestDay } from '../lib/papers.js'

const PUB_TYPES = [
  ['journal', '논문'],
  ['conference', '학회'],
  ['patent', '특허'],
  ['project', '과제'],
]
const WEEK = ['월', '화', '수', '목', '금', '토', '일']

function Box({ title, to, children, wide }) {
  return (
    <section className={`card bento-card${wide ? ' wide' : ''}`}>
      <div className="bento-head">
        <h2>{title}</h2>
        {to && <Link to={to} className="more" aria-label={`${title} 전체 보기`}>전체 보기</Link>}
      </div>
      {children}
    </section>
  )
}

function Status({ st, empty, children }) {
  if (st.status === 'loading') return <p className="empty">불러오고 있어요.</p>
  if (st.status === 'error') return <p className="empty">데이터를 불러오지 못했어요. 잠시 뒤 새로고침해 주세요.</p>
  return empty ? <p className="empty">{empty}</p> : children
}

function AboutCard() {
  const st = useSiteData('about')
  const a = st.data || {}
  const links = [
    ['GitHub', a.links?.github],
    ['Email', a.links?.email ? `mailto:${a.links.email}` : ''],
    ['Scholar', a.links?.scholar],
  ].filter(([, u]) => u && (u.startsWith('mailto:') || safeUrl(u)))
  return (
    <Box title="내 소개" to="/about">
      <Status st={st} empty={st.status === 'ok' && !a.name && !a.tagline ? '소개를 준비하고 있어요.' : null}>
        <div className="about-name">
          <strong>{a.name}</strong>
          {a.affiliation && <span className="muted-inline">{a.affiliation}</span>}
        </div>
        {a.status && <span className="pill"><i className="dot" aria-hidden="true" />{a.status}</span>}
        {a.tagline && <p className="tagline">{a.tagline}</p>}
        {a.areas?.length > 0 && (
          <div className="chips">{a.areas.map((x) => <span className="chip" key={x}>{x}</span>)}</div>
        )}
        {links.length > 0 && (
          <div className="links">
            {links.map(([l, u]) => <a key={l} href={u.startsWith('mailto:') ? u : safeUrl(u)} {...EXTERNAL}>{l}</a>)}
          </div>
        )}
      </Status>
    </Box>
  )
}

function PubCard() {
  const st = useSiteData('publications')
  const items = st.data?.items || []
  const latest = [...items]
    .sort((x, y) => (y.highlight ? 1 : 0) - (x.highlight ? 1 : 0) || (y.year || 0) - (x.year || 0) || (y.month || 0) - (x.month || 0))
    .slice(0, 4)
  return (
    <Box title="연구 실적" to="/publications">
      <Status st={st} empty={st.status === 'ok' && !items.length ? '아직 등록된 실적이 없어요.' : null}>
        <div className="counts">
          {PUB_TYPES.map(([t, l]) => (
            <Link key={t} to={`/publications?type=${t}`} className="count">
              <span>{l}</span><strong>{items.filter((i) => i.type === t).length}</strong>
            </Link>
          ))}
        </div>
        <ul className="plain-list">
          {latest.map((p) => (
            <li key={p.id}>
              {p.highlight && <span className="star" aria-label="하이라이트">★</span>}
              <span className="ellipsis">{p.title}</span>
              <span className="muted-inline">{p.year}</span>
            </li>
          ))}
        </ul>
      </Status>
    </Box>
  )
}

function JournalCard() {
  const st = usePosts()
  const admin = useAdmin().status === 'admin'
  const posts = sortPosts(listPosts(st.posts, admin)).slice(0, 4)
  return (
    <Box title="최근 연구 일지" to="/journal" wide>
      <Status st={st} empty={st.status === 'ok' && !posts.length ? '아직 공개된 연구 일지가 없어요.' : null}>
        <ul className="journal-mini">
          {posts.map((p) => {
            const th = thumbnail(p.html)
            return (
              <li key={p.id}>
                <Link to={`/journal/${encodeURIComponent(p.id)}`} className="journal-mini-item">
                  <div className="thumb">{th ? <img src={th} alt="" loading="lazy" /> : <span aria-hidden="true">📝</span>}</div>
                  <div className="journal-mini-text">
                    <span className="cat">{p.category}</span>
                    <strong className="ellipsis">{p.title}</strong>
                    <span className="muted-inline">{formatDate(p.createdAt)}{p.isPublic === false && <span className="badge-private" aria-label="비공개 글"> 🔒 비공개</span>}</span>
                  </div>
                </Link>
              </li>
            )
          })}
        </ul>
      </Status>
    </Box>
  )
}

// 가장 최근 기록일의 논문 3편까지 (papers.json 스냅샷)
function PapersCard() {
  const st = useSiteData('papers')
  const list = latestDay(st.data?.items || [])
  return (
    <Box title="논문 레이더" to="/papers" wide>
      <Status st={st} empty={st.status === 'ok' && !list.length ? '아직 기록한 논문이 없어요.' : null}>
        <p className="muted-inline">{list[0]?.date} 기록</p>
        <ul className="plain-list">
          {list.map((p) => (
            <li key={p.row}>
              {p.link ? <a className="ellipsis" href={p.link} {...EXTERNAL}>{p.title}</a> : <span className="ellipsis">{p.title}</span>}
              <span className="muted-inline">{[p.venue, p.year].filter(Boolean).join(' · ')}</span>
            </li>
          ))}
        </ul>
      </Status>
    </Box>
  )
}

function CalendarCard() {
  const st = useSiteData('events')
  const items = st.data?.items || []
  const t = today()
  const next = upcoming(items)
  return (
    <Box title="캘린더" to="/calendar" wide>
      <Status st={st}>
        <div className="week-strip">
          {thisWeek().map((d, i) => {
            const evs = eventsOn(items, d)
            return (
              <div key={i} className={`week-day${sameDay(d, t) ? ' today' : ''}`}>
                <span className="wd">{WEEK[i]}</span>
                <span className="dn">{d.getDate()}</span>
                {evs.slice(0, 2).map((e) => (
                  <span key={e.id} className="ev" style={{ borderLeftColor: typeOf(e.type).color }} title={e.title}>{e.title}</span>
                ))}
                {evs.length > 2 && <span className="ev-more">+{evs.length - 2}</span>}
              </div>
            )
          })}
        </div>
        {next.length ? (
          <ul className="plain-list upcoming">
            {next.map((e) => (
              <li key={e.id}>
                <span className="dday">{dday(e.date)}</span>
                <span className="type-dot" style={{ background: typeOf(e.type).color }} aria-hidden="true" />
                <span className="ellipsis">{e.title}</span>
                <span className="muted-inline">{e.date}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="empty small">60일 안에 다가오는 일정이 없어요.</p>
        )}
      </Status>
    </Box>
  )
}

export default function Dashboard() {
  return (
    <Page wide>
      <div className="bento">
        <AboutCard />
        <PubCard />
        <JournalCard />
        <PapersCard />
        <section className="card bento-card wide">
          <div className="bento-head"><h2>GitHub 기록</h2></div>
          <GitHubContrib />
        </section>
        <CalendarCard />
      </div>
    </Page>
  )
}
