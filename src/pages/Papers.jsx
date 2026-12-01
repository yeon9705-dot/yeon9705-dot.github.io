import { useEffect, useMemo, useRef, useState } from 'react'
import Page, { Card, Empty } from '../components/Page.jsx'
import Modal from '../components/Modal.jsx'
import { Icon, toast } from '../components/ui.jsx'
import { useSiteData } from '../lib/siteData.js'
import { saveSiteData } from '../lib/siteEdit.js'
import { useAdmin } from '../lib/admin.js'
import { FIELD_FILTERS } from '../papersConfig.js'
import { FIELDS, toPapers, toPublic, sortPapers, groupByDate, matchPaper, detectMapping } from '../lib/papers.js'
import { MODES, loadSource, saveSource, loadApiKey, saveApiKey, fetchRows, fetchGviz, parseSheet } from '../lib/papersSource.js'
import { connect, disconnect, useGoogle, SCOPES, explainGoogle, GoogleError } from '../lib/google.js'
import { EXTERNAL } from '../security.js'

const VIEW_KEY = 'papers-view'
const readView = () => { try { return localStorage.getItem(VIEW_KEY) || 'card' } catch (e) { return 'card' } }
const sameItems = (a, b) => JSON.stringify(a || []) === JSON.stringify(b || [])

// ---------- 관리자: 데이터 소스 설정 ----------
function SourceModal({ src, headers, onSave, onClose }) {
  const [s, setS] = useState(src)
  const [key, setKey] = useState(loadApiKey())
  const g = useGoogle(SCOPES.sheets)
  const [gErr, setGErr] = useState('')
  const auto = headers ? detectMapping(headers) : {}
  const set = (k, v) => setS({ ...s, [k]: v })
  const setMap = (k, v) => set('mapping', { ...(s.mapping || {}), [k]: v })
  const curName = (k) => (s.mapping && s.mapping[k] !== undefined ? s.mapping[k] : auto[k] !== undefined ? headers[auto[k]] : '')

  return (
    <Modal title="논문 레이더 데이터 소스" wide onClose={onClose} footer={
      <>
        <button className="btn" onClick={onClose} aria-label="취소">취소</button>
        <button className="btn primary" aria-label="소스 저장" onClick={() => { saveApiKey(s.mode === 'apikey' ? key.trim() : loadApiKey()); onSave(s) }}>저장하고 불러오기</button>
      </>
    }>
      <div className="form-grid">
        <div className="seg" role="radiogroup" aria-label="데이터 소스">
          {MODES.map(([m, l]) => (
            <button key={m} role="radio" aria-checked={s.mode === m} className={`seg-btn${s.mode === m ? ' active' : ''}`} onClick={() => set('mode', m)} aria-label={l}>{l}</button>
          ))}
        </div>
        {s.mode === 'sample' && <p className="hint">가상의 예시 논문 8편이에요. 날짜 형식·비공개 행·날짜 없는 행이 섞여 있어요.</p>}
        {s.mode !== 'sample' && (
          <label className="field">구글 시트 주소
            <input value={s.sheet} onChange={(e) => set('sheet', e.target.value)} placeholder="https://docs.google.com/spreadsheets/d/…/edit#gid=0" aria-label="구글 시트 주소" />
            <span className="hint">{parseSheet(s.sheet).id ? `시트 ID 인식됨 · gid ${parseSheet(s.sheet).gid}` : '주소를 그대로 붙여 넣어요.'}</span>
          </label>
        )}
        {s.mode === 'gviz' && <p className="hint">시트를 「링크가 있는 모든 사용자: 뷰어」로 공유해야 해요. 링크를 아는 사람은 코멘트·비공개 행을 포함한 시트 전체를 볼 수 있어요.</p>}
        {(s.mode === 'apikey' || s.mode === 'oauth') && (
          <label className="field">범위 (선택)
            <input value={s.range} onChange={(e) => set('range', e.target.value)} placeholder="시트1!A:L (비우면 첫 시트 A:Z)" aria-label="시트 범위" />
          </label>
        )}
        {s.mode === 'apikey' && (
          <label className="field">API Key
            <input value={key} onChange={(e) => setKey(e.target.value)} type="password" autoComplete="off" aria-label="Google API Key" />
            <span className="hint">웹사이트(리퍼러)를 이 사이트로, API를 Google Sheets API로 제한한 키만 쓰세요. 키는 이 브라우저에만 저장되고 커밋되지 않아요.</span>
          </label>
        )}
        {s.mode === 'oauth' && (
          <div className="google-box">
            <span>{g.status === 'ok' ? 'Google 연결됨 (spreadsheets.readonly)' : g.status === 'expired' ? 'Google 연결이 만료됐어요' : 'Google 연결 안 됨'}</span>
            {g.status === 'ok'
              ? <button className="btn small" onClick={() => disconnect(SCOPES.sheets)} aria-label="Google 시트 연결 해제">연결 해제</button>
              : <button className="btn small" aria-label="Google 시트 연결" onClick={() => { setGErr(''); connect(SCOPES.sheets).catch((e) => setGErr(explainGoogle(e))) }}>{g.status === 'expired' ? '다시 연결' : 'Google 연결'}</button>}
            {gErr && <p className="error" role="alert">{gErr}</p>}
            <span className="hint">토큰은 이 탭에만 보관하고(sessionStorage), 시트 내용은 이 브라우저에서만 읽어요.</span>
          </div>
        )}
        {headers && (
          <details className="mapping">
            <summary>열 매핑 (자동 인식 결과를 바꿀 수 있어요)</summary>
            <div className="mapping-grid">
              {FIELDS.map((f) => (
                <label key={f.key} className="field">{f.label}
                  <select value={curName(f.key)} onChange={(e) => setMap(f.key, e.target.value)} aria-label={`${f.label} 열`}>
                    <option value="">(없음)</option>
                    {headers.map((h, i) => h && <option key={i} value={h}>{h}</option>)}
                  </select>
                </label>
              ))}
            </div>
            <button className="tag-link" onClick={() => set('mapping', null)} aria-label="자동 인식으로 되돌리기">자동 인식으로 되돌리기</button>
          </details>
        )}
        <label className="check"><input type="checkbox" checked={!!s.autoSync} onChange={(e) => set('autoSync', e.target.checked)} aria-label="자동 동기화" /> 자동 동기화: 불러온 공개 내용이 스냅샷과 다르면 papers.json을 자동 커밋</label>
        {s.mode === 'gviz' && (
          <label className="check"><input type="checkbox" checked={!!s.visitorLive} onChange={(e) => set('visitorLive', e.target.checked)} aria-label="방문자 실시간 갱신" /> 방문자 화면도 시트에서 실시간으로 갱신 (스냅샷에 시트 주소가 들어가요. 방문자 브라우저가 시트 전체를 받아 허용 열만 보여 줘요)</label>
        )}
      </div>
    </Modal>
  )
}

// ---------- 목록 ----------
function PaperCard({ p, admin }) {
  return (
    <li className="paper-item">
      <div className="paper-head">
        {admin && p.important && <span className="star" aria-label="중요">★</span>}
        {p.link ? <a href={p.link} {...EXTERNAL} className="paper-title">{p.title}</a> : <strong className="paper-title">{p.title}</strong>}
        {admin && p.private && <span className="badge-private">🔒 비공개</span>}
      </div>
      <div className="muted-inline paper-meta">{[p.authors, p.venue, p.year].filter(Boolean).join(' · ')}</div>
      {p.summary && <p className="paper-sum">{p.summary}</p>}
      <div className="chips paper-chips">
        {(p.band || []).map((x) => <span key={x} className="chip small">{x}</span>)}
        {(p.method || []).map((x) => <span key={x} className="chip small gray">{x}</span>)}
        {admin && (p.keywords || []).map((x) => <span key={x} className="chip small outline">#{x}</span>)}
      </div>
      {admin && (p.status || p.comment || p.importance) && (
        <p className="paper-admin">{[p.importance && `중요도 ${p.importance}`, p.status, p.comment].filter(Boolean).join(' · ')}</p>
      )}
    </li>
  )
}

function PaperTable({ list, admin }) {
  return (
    <div className="table-wrap">
      <table className="paper-table">
        <thead>
          <tr>
            <th>기록일</th><th>제목</th><th>저자</th><th>저널/학회</th><th>연도</th><th>대역</th><th>기법</th>
            {admin && <><th>키워드</th><th>중요도</th><th>읽음</th><th>코멘트</th></>}
          </tr>
        </thead>
        <tbody>
          {list.map((p) => (
            <tr key={p.row}>
              <td className="nowrap">{p.date || '—'}</td>
              <td>{p.link ? <a href={p.link} {...EXTERNAL}>{p.title}</a> : p.title}{admin && p.private && ' 🔒'}</td>
              <td>{p.authors}</td><td>{p.venue}</td><td>{p.year}</td>
              <td>{(p.band || []).join(', ')}</td><td>{(p.method || []).join(', ')}</td>
              {admin && <><td>{(p.keywords || []).join(', ')}</td><td>{p.importance}</td><td>{p.status}</td><td>{p.comment}</td></>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function MultiChips({ f, value, onChange, counts }) {
  return (
    <div className="filter-row" role="group" aria-label={f.label}>
      <span className="filter-label">{f.label}</span>
      <div className="chips">
        {f.options.map((o) => {
          const on = value.includes(o.label)
          return (
            <button key={o.label} className={`chip-btn small${on ? ' active' : ''}`} aria-pressed={on} aria-label={`${f.label} ${o.label}`}
              onClick={() => onChange(on ? value.filter((x) => x !== o.label) : [...value, o.label])}>
              {o.label} <span>{counts[o.label] || 0}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

export default function Papers() {
  const snap = useSiteData('papers')
  const admin = useAdmin().status === 'admin'
  const [src, setSrc] = useState(loadSource)
  const [live, setLive] = useState(null) // { headers, papers, at }
  const [liveErr, setLiveErr] = useState('')
  const [loading, setLoading] = useState(false)
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [view, setView] = useState(readView)
  const [oldest, setOldest] = useState(false)
  const [q, setQ] = useState('')
  const [kw, setKw] = useState('')
  const [venue, setVenue] = useState('')
  const [year, setYear] = useState('')
  const [imp, setImp] = useState(false)
  const [sel, setSel] = useState(() => Object.fromEntries(FIELD_FILTERS.map((f) => [f.key, []])))
  const synced = useRef(false)

  useEffect(() => { try { localStorage.setItem(VIEW_KEY, view) } catch (e) { /* 무시 */ } }, [view])

  // 관리자: 설정한 소스에서 전체 열을 불러와요.
  const loadLive = async (s = src) => {
    setLoading(true); setLiveErr('')
    try {
      const rows = await fetchRows(s)
      const r = toPapers(rows, s.mapping)
      setLive({ ...r, at: new Date() })
      return r
    } catch (e) {
      setLiveErr(e instanceof GoogleError ? explainGoogle(e) : e.message || '불러오지 못했어요.')
      return null
    } finally { setLoading(false) }
  }
  useEffect(() => {
    if (admin) loadLive()
    else setLive(null) // 로그아웃하면 전체 열을 메모리에서 지워요
  }, [admin]) // eslint-disable-line react-hooks/exhaustive-deps

  // 방문자: 스냅샷에 실시간 설정이 있으면 시트에서 다시 읽어 허용 열만 보여 줘요.
  const [visitorLive, setVisitorLive] = useState(null)
  const liveCfg = snap.data?.live
  useEffect(() => {
    if (admin || !liveCfg?.sheet) return
    let off = false
    fetchGviz(liveCfg.sheet).then((rows) => { if (!off) setVisitorLive(toPublic(toPapers(rows, liveCfg.mapping).papers)) }).catch(() => { /* 스냅샷 유지 */ })
    return () => { off = true }
  }, [admin, liveCfg?.sheet]) // eslint-disable-line react-hooks/exhaustive-deps

  const publicOf = (r) => toPublic(r.papers)
  const snapshotBody = (r, s) => ({
    items: publicOf(r),
    live: s.mode === 'gviz' && s.visitorLive ? { sheet: s.sheet, mapping: s.mapping || null } : null,
  })
  const commitSnapshot = async (r = live, s = src, auto = false) => {
    if (!r) return
    setSaving(true)
    try {
      const body = snapshotBody(r, s)
      await saveSiteData('papers', (latest) => ({ ...latest, ...body }), `논문 레이더 스냅샷${auto ? ' (자동 동기화)' : ''}: ${body.items.length}편`)
    } catch (e) {
      toast(`스냅샷을 저장하지 못했어요. (${e.message || e})`)
    } finally { setSaving(false) }
  }

  // 자동 동기화(기본 꺼짐): 공개 내용이 스냅샷과 다를 때 한 번만 커밋
  useEffect(() => {
    if (!admin || !src.autoSync || !live || snap.status !== 'ok' || synced.current) return
    const body = snapshotBody(live, src)
    if (sameItems(body.items, snap.data?.items) && JSON.stringify(body.live) === JSON.stringify(snap.data?.live || null)) return
    synced.current = true
    commitSnapshot(live, src, true)
  }, [admin, live, snap.status]) // eslint-disable-line react-hooks/exhaustive-deps

  const base = admin && live ? live.papers : visitorLive || snap.data?.items || []
  const source = admin && live ? '실시간 (관리자: 전체 열)' : visitorLive ? '실시간' : snap.data?.updatedAt ? `스냅샷 ${new Date(snap.data.updatedAt).toLocaleString('ko-KR')}` : '스냅샷'

  const opts = useMemo(() => {
    const uniq = (a) => [...new Set(a.filter(Boolean))]
    return {
      kws: uniq(base.flatMap((p) => p.keywords || [])).sort((a, b) => a.localeCompare(b)),
      venues: uniq(base.map((p) => p.venue)).sort((a, b) => a.localeCompare(b)),
      years: uniq(base.map((p) => p.year)).sort((a, b) => b.localeCompare(a)),
    }
  }, [base])

  const filtered = base.filter((p) =>
    matchPaper(p, q) &&
    (!kw || (p.keywords || []).includes(kw)) &&
    (!venue || p.venue === venue) &&
    (!year || p.year === year) &&
    (!imp || p.important) &&
    FIELD_FILTERS.every((f) => !sel[f.key].length || sel[f.key].some((x) => (p[f.key] || []).includes(x))),
  )
  const sorted = sortPapers(filtered, oldest)
  const counts = Object.fromEntries(FIELD_FILTERS.map((f) => [f.key, Object.fromEntries(f.options.map((o) => [o.label, base.filter((p) => (p[f.key] || []).includes(o.label)).length]))]))
  const anyFilter = q || kw || venue || year || imp || FIELD_FILTERS.some((f) => sel[f.key].length)
  const reset = () => { setQ(''); setKw(''); setVenue(''); setYear(''); setImp(false); setSel(Object.fromEntries(FIELD_FILTERS.map((f) => [f.key, []]))) }

  return (
    <Page title="논문 레이더" wide>
      {admin && (
        <Card className="radar-admin">
          <div className="radar-admin-row">
            <span className="muted-inline">소스: {MODES.find(([m]) => m === src.mode)?.[1]}{loading ? ' · 불러오는 중…' : live ? ` · ${live.papers.length}편 (비공개 ${live.papers.filter((p) => p.private).length})` : ''}</span>
            <div className="admin-row">
              <button className="btn small" onClick={() => setEditing(true)} aria-label="데이터 소스 설정">소스 설정</button>
              <button className="btn small" onClick={() => loadLive()} disabled={loading} aria-label="다시 불러오기">다시 불러오기</button>
              <button className="btn small primary" onClick={() => commitSnapshot()} disabled={!live || saving} aria-label="스냅샷 저장">{saving ? '저장 중…' : '스냅샷 저장'}</button>
            </div>
          </div>
          {live && <p className="hint">스냅샷 저장 = 비공개 행을 빼고 허용 열(기록일·제목·저자·저널·연도·분야·요약·링크)만 papers.json에 커밋. 지금 저장하면 {publicOf(live).length}편.{src.autoSync ? ' 자동 동기화 켜짐.' : ''}</p>}
          {liveErr && <p className="error" role="alert">{liveErr}</p>}
        </Card>
      )}
      {editing && (
        <SourceModal src={src} headers={live?.headers} onClose={() => setEditing(false)}
          onSave={(s) => { saveSource(s); setSrc(s); setEditing(false); synced.current = false; loadLive(s) }} />
      )}

      <form className="search" role="search" onSubmit={(e) => e.preventDefault()}>
        <Icon name="search" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="제목, 저자, 저널, 요약 검색 (공백 = 모두 포함)" aria-label="논문 검색" />
        {q && <button type="button" className="icon-btn plain" aria-label="검색어 지우기" onClick={() => setQ('')}><Icon name="x" size={16} /></button>}
      </form>

      <Card className="radar-filters">
        {FIELD_FILTERS.map((f) => (
          <MultiChips key={f.key} f={f} value={sel[f.key]} counts={counts[f.key]} onChange={(v) => setSel({ ...sel, [f.key]: v })} />
        ))}
        <div className="filter-row selects">
          {admin && (
            <select value={kw} onChange={(e) => setKw(e.target.value)} aria-label="키워드 필터">
              <option value="">키워드 전체</option>
              {opts.kws.map((x) => <option key={x}>{x}</option>)}
            </select>
          )}
          <select value={venue} onChange={(e) => setVenue(e.target.value)} aria-label="저널 필터">
            <option value="">저널/학회 전체</option>
            {opts.venues.map((x) => <option key={x}>{x}</option>)}
          </select>
          <select value={year} onChange={(e) => setYear(e.target.value)} aria-label="연도 필터">
            <option value="">연도 전체</option>
            {opts.years.map((x) => <option key={x}>{x}</option>)}
          </select>
          {admin && <label className="check"><input type="checkbox" checked={imp} onChange={(e) => setImp(e.target.checked)} aria-label="중요 논문만" /> 중요만</label>}
          {anyFilter && <button className="tag-link" onClick={reset} aria-label="필터 초기화">초기화</button>}
        </div>
      </Card>

      <div className="radar-bar">
        <span className="muted-inline">{sorted.length}편 · {source}</span>
        <div className="seg small" role="group" aria-label="정렬과 보기">
          <button className={`seg-btn${!oldest ? ' active' : ''}`} onClick={() => setOldest(false)} aria-pressed={!oldest} aria-label="최신순">최신순</button>
          <button className={`seg-btn${oldest ? ' active' : ''}`} onClick={() => setOldest(true)} aria-pressed={oldest} aria-label="오래된순">오래된순</button>
          <span className="seg-gap" />
          <button className={`seg-btn${view === 'card' ? ' active' : ''}`} onClick={() => setView('card')} aria-pressed={view === 'card'} aria-label="카드 보기">카드</button>
          <button className={`seg-btn${view === 'table' ? ' active' : ''}`} onClick={() => setView('table')} aria-pressed={view === 'table'} aria-label="표 보기">표</button>
        </div>
      </div>

      {snap.status === 'loading' && !live && <Card><Empty>불러오고 있어요.</Empty></Card>}
      {snap.status === 'error' && !live && <Card><Empty>데이터를 불러오지 못했어요. 잠시 뒤 새로고침해 주세요.</Empty></Card>}
      {(snap.status === 'ok' || live) && !sorted.length && <Card><Empty>{anyFilter ? '조건에 맞는 논문이 없어요.' : '아직 기록한 논문이 없어요.'}</Empty></Card>}
      {sorted.length > 0 && (view === 'table'
        ? <Card className="list-card"><PaperTable list={sorted} admin={admin} /></Card>
        : groupByDate(sorted).map((g) => (
          <section key={g.date || 'none'} className="paper-group">
            <h2 className="paper-date">{g.date || '날짜 없음'} <span>{g.items.length}편</span></h2>
            <Card className="list-card"><ul className="paper-list">{g.items.map((p) => <PaperCard key={p.row} p={p} admin={admin} />)}</ul></Card>
          </section>
        )))}
    </Page>
  )
}
