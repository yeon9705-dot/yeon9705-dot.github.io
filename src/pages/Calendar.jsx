import { useState } from 'react'
import Page, { Card, Empty } from '../components/Page.jsx'
import { useSiteData } from '../lib/siteData.js'
import { EVENT_TYPES, typeOf, eventsOn, upcoming, dday, today, addDays, sameDay } from '../lib/events.js'
import { safeUrl, EXTERNAL } from '../security.js'
import { Icon } from '../components/ui.jsx'

const WEEK = ['월', '화', '수', '목', '금', '토', '일']
const fmt = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

function EventItem({ e }) {
  const url = safeUrl(e.url)
  return (
    <li className="event-item">
      <span className="type-dot" style={{ background: typeOf(e.type).color }} aria-hidden="true" />
      <div className="event-text">
        <strong>{url ? <a href={url} {...EXTERNAL}>{e.title}</a> : e.title}</strong>
        <span className="muted-inline">{typeOf(e.type).label} · {e.date}{e.endDate ? ` ~ ${e.endDate}` : ''}</span>
        {e.note && <p className="muted">{e.note}</p>}
      </div>
    </li>
  )
}

export default function Calendar() {
  const st = useSiteData('events')
  const items = st.data?.items || []
  const t = today()
  const [month, setMonth] = useState(new Date(t.getFullYear(), t.getMonth(), 1))
  const [sel, setSel] = useState(t)

  // 6주(42칸), 월요일 시작
  const start = addDays(month, -((month.getDay() + 6) % 7))
  const cells = Array.from({ length: 42 }, (_, i) => addDays(start, i))
  const move = (n) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1))
  const selEvents = eventsOn(items, sel)
  const next = upcoming(items, 60, 20)

  return (
    <Page title="캘린더" wide>
      {st.status === 'error' && <Card><Empty>데이터를 불러오지 못했어요. 잠시 뒤 새로고침해 주세요.</Empty></Card>}
      <div className="cal-layout">
        <Card className="cal-card">
          <div className="cal-head">
            <button className="icon-btn" onClick={() => move(-1)} aria-label="이전 달"><Icon name="left" /></button>
            <strong className="cal-title">{month.getFullYear()}년 {month.getMonth() + 1}월</strong>
            <button className="icon-btn" onClick={() => move(1)} aria-label="다음 달"><Icon name="right" /></button>
            <button className="admin-btn" onClick={() => { setMonth(new Date(t.getFullYear(), t.getMonth(), 1)); setSel(t) }} aria-label="오늘로 이동">오늘</button>
          </div>
          <div className="cal-grid">
            {WEEK.map((w) => <div key={w} className="cal-wd">{w}</div>)}
            {cells.map((d) => {
              const evs = eventsOn(items, d)
              const out = d.getMonth() !== month.getMonth()
              return (
                <button key={fmt(d)} onClick={() => setSel(d)} aria-label={`${fmt(d)} 일정 ${evs.length}개`}
                  className={`cal-cell${out ? ' out' : ''}${sameDay(d, t) ? ' today' : ''}${sameDay(d, sel) ? ' sel' : ''}`}>
                  <span className="cal-dn">{d.getDate()}</span>
                  <span className="cal-dots">
                    {evs.slice(0, 3).map((e) => <i key={e.id} style={{ background: typeOf(e.type).color }} />)}
                  </span>
                  <span className="cal-evs">
                    {evs.slice(0, 2).map((e) => <span key={e.id} className="ev" style={{ borderLeftColor: typeOf(e.type).color }}>{e.title}</span>)}
                    {evs.length > 2 && <span className="ev-more">+{evs.length - 2}</span>}
                  </span>
                </button>
              )
            })}
          </div>
          <div className="legend">
            {Object.entries(EVENT_TYPES).map(([k, v]) => <span key={k}><i style={{ background: v.color }} />{v.label}</span>)}
          </div>
        </Card>
        <div className="cal-side">
          <Card>
            <h2 className="section-title">{sel.getMonth() + 1}월 {sel.getDate()}일</h2>
            {selEvents.length ? <ul className="event-list">{selEvents.map((e) => <EventItem key={e.id} e={e} />)}</ul> : <Empty>이날은 일정이 없어요.</Empty>}
          </Card>
          <Card>
            <h2 className="section-title">다가오는 일정 (60일)</h2>
            {next.length ? (
              <ul className="plain-list upcoming">
                {next.map((e) => (
                  <li key={e.id}><span className="dday">{dday(e.date)}</span><span className="type-dot" style={{ background: typeOf(e.type).color }} aria-hidden="true" /><span className="ellipsis">{e.title}</span><span className="muted-inline">{e.date}</span></li>
                ))}
              </ul>
            ) : <Empty>60일 안에 다가오는 일정이 없어요.</Empty>}
          </Card>
        </div>
      </div>
    </Page>
  )
}
