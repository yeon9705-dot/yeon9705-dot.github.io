import { useEffect, useState } from 'react'
import Page, { Card, Empty } from '../components/Page.jsx'
import AdminOnly from '../components/AdminOnly.jsx'
import FormModal from '../components/FormModal.jsx'
import { Confirm } from '../components/Modal.jsx'
import { useSiteData } from '../lib/siteData.js'
import { saveSiteData, newId } from '../lib/siteEdit.js'
import { EVENT_TYPES, GOOGLE_TYPE, typeOf, eventsOn, upcoming, dday, today, addDays, sameDay } from '../lib/events.js'
import { useAdmin } from '../lib/admin.js'
import { useGoogle, connect, disconnect, SCOPES, explainGoogle } from '../lib/google.js'
import { fetchRange, clearGcal } from '../lib/gcal.js'
import { safeUrl, EXTERNAL } from '../security.js'
import { Icon } from '../components/ui.jsx'

const WEEK = ['월', '화', '수', '목', '금', '토', '일']
const fmt = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

const FIELDS = [
  { name: 'title', label: '제목', required: true },
  { name: 'date', label: '날짜', type: 'date', required: true },
  { name: 'endDate', label: '끝나는 날 (하루 일정이면 비우기)', type: 'date' },
  { name: 'type', label: '분류', type: 'select', options: Object.entries(EVENT_TYPES).map(([k, v]) => [k, v.label]) },
  { name: 'url', label: '링크' },
  { name: 'note', label: '메모', type: 'textarea' },
]

// 관리자 전용: 구글 캘린더 연결 카드
function GoogleCard({ g, err, loading, count, onConnect }) {
  return (
    <Card>
      <h2 className="section-title">Google 캘린더</h2>
      {g.status === 'ok' && <p className="muted">연결됨 · 이 달 일정 {loading ? '불러오는 중…' : `${count}개`}</p>}
      {g.status === 'expired' && <p className="muted">Google 연결이 만료됐어요. 다시 연결해 주세요.</p>}
      {g.status === 'none' && <p className="muted">내 Google 일정을 이 브라우저에서만 함께 보여 줘요. 방문자에게는 보이지 않고, 어디에도 저장·커밋하지 않아요.</p>}
      {err && <p className="error" role="alert">{err}</p>}
      <div className="admin-row">
        {g.status === 'ok'
          ? <button className="btn small" onClick={() => { disconnect(SCOPES.calendar); clearGcal() }} aria-label="Google 캘린더 연결 해제">연결 해제</button>
          : <button className="btn small primary" onClick={onConnect} aria-label="Google 캘린더 연결">{g.status === 'expired' ? '다시 연결' : 'Google 캘린더 연결'}</button>}
      </div>
    </Card>
  )
}

function EventItem({ e, onEdit, onRemove }) {
  const url = safeUrl(e.url)
  return (
    <li className="event-item">
      <span className="type-dot" style={{ background: typeOf(e.type).color }} aria-hidden="true" />
      <div className="event-text">
        <strong>{url ? <a href={url} {...EXTERNAL}>{e.title}</a> : e.title}</strong>
        <span className="muted-inline">{typeOf(e.type).label}{e.time ? ` · ${e.time}` : ''} · {e.date}{e.endDate ? ` ~ ${e.endDate}` : ''}</span>
        {e.note && <p className="muted">{e.note}</p>}
        {!e.google && <AdminOnly>
          <div className="admin-row">
            <button className="tag-link" onClick={() => onEdit(e)} aria-label={`${e.title} 수정`}>수정</button>
            <button className="tag-link danger" onClick={() => onRemove(e)} aria-label={`${e.title} 삭제`}>삭제</button>
          </div>
        </AdminOnly>}
      </div>
    </li>
  )
}

export default function Calendar() {
  const st = useSiteData('events')
  const siteItems = st.data?.items || []
  const t = today()
  const [month, setMonth] = useState(new Date(t.getFullYear(), t.getMonth(), 1))
  const [sel, setSel] = useState(t)
  const [editing, setEditing] = useState(null)
  const [removing, setRemoving] = useState(null)
  const [busy, setBusy] = useState(false)

  // 6주(42칸), 월요일 시작
  const start = addDays(month, -((month.getDay() + 6) % 7))

  // 관리자: 구글 캘린더 (보이는 6주 범위만 읽어요)
  const admin = useAdmin().status === 'admin'
  const g = useGoogle(SCOPES.calendar)
  const [gEvents, setGEvents] = useState([])
  const [gErr, setGErr] = useState('')
  const [gLoading, setGLoading] = useState(false)
  useEffect(() => {
    if (!admin || g.status !== 'ok') { setGEvents([]); return }
    let off = false
    setGLoading(true); setGErr('')
    fetchRange(start, addDays(start, 42))
      .then((list) => { if (!off) setGEvents(list) })
      .catch((e) => { if (!off) { setGEvents([]); setGErr(explainGoogle(e)) } })
      .finally(() => { if (!off) setGLoading(false) })
    return () => { off = true }
  }, [admin, g.status, start.getTime()]) // eslint-disable-line react-hooks/exhaustive-deps
  const onConnect = () => { setGErr(''); connect(SCOPES.calendar).catch((e) => setGErr(explainGoogle(e))) }
  const items = gEvents.length ? [...siteItems, ...gEvents] : siteItems
  const cells = Array.from({ length: 42 }, (_, i) => addDays(start, i))
  const move = (n) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1))
  const selEvents = eventsOn(items, sel)
  const next = upcoming(items, 60, 20)

  return (
    <Page title="캘린더" wide>
      <AdminOnly>
        <div className="admin-bar"><button className="btn" onClick={() => setEditing({ date: fmt(sel), type: 'seminar' })} aria-label="일정 추가">일정 추가</button></div>
        {editing && (
          <FormModal title={editing.id ? '일정 수정' : '일정 추가'} fields={FIELDS} initial={editing} onClose={() => setEditing(null)}
            onSubmit={async (v) => {
              const ev = { ...v, id: editing.id || newId('e') }
              Object.keys(ev).forEach((k) => { if (ev[k] === '') delete ev[k] })
              await saveSiteData('events', (latest) => {
                const items = [...(latest.items || [])]
                const i = items.findIndex((x) => x.id === ev.id)
                if (i >= 0) items[i] = ev
                else items.push(ev)
                return { ...latest, items }
              }, `일정 ${editing.id ? '수정' : '추가'}: ${ev.title}`)
              setEditing(null)
            }} />
        )}
        {removing && (
          <Confirm title="일정 삭제" danger okLabel="삭제" busy={busy} message={`「${removing.title}」을(를) 지울까요?`} onClose={() => setRemoving(null)}
            onOk={async () => {
              setBusy(true)
              try {
                await saveSiteData('events', (latest) => ({ ...latest, items: (latest.items || []).filter((x) => x.id !== removing.id) }), `일정 삭제: ${removing.title}`)
                setRemoving(null)
              } finally { setBusy(false) }
            }} />
        )}
      </AdminOnly>
      {st.status === 'error' &&<Card><Empty>데이터를 불러오지 못했어요. 잠시 뒤 새로고침해 주세요.</Empty></Card>}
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
            {gEvents.length > 0 && <span><i style={{ background: GOOGLE_TYPE.color }} />{GOOGLE_TYPE.label}</span>}
          </div>
        </Card>
        <div className="cal-side">
          {admin && <GoogleCard g={g} err={gErr} loading={gLoading} count={gEvents.filter((e) => (e.endDate || e.date) >= fmt(month) && e.date <= fmt(new Date(month.getFullYear(), month.getMonth() + 1, 0))).length} onConnect={onConnect} />}
          <Card>
            <h2 className="section-title">{sel.getMonth() + 1}월 {sel.getDate()}일</h2>
            {selEvents.length ? <ul className="event-list">{selEvents.map((e) => <EventItem key={e.id} e={e} onEdit={(x) => setEditing({ ...x })} onRemove={setRemoving} />)}</ul> : <Empty>이날은 일정이 없어요.</Empty>}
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
