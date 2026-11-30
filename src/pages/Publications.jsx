import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import Page, { Card, Empty } from '../components/Page.jsx'
import AdminOnly from '../components/AdminOnly.jsx'
import FormModal from '../components/FormModal.jsx'
import { Confirm } from '../components/Modal.jsx'
import { useSiteData } from '../lib/siteData.js'
import { saveSiteData, newId } from '../lib/siteEdit.js'
import { safeUrl, EXTERNAL } from '../security.js'
import { copyText, Icon } from '../components/ui.jsx'

export const PUB_TYPES = [
  ['journal', '논문'],
  ['conference', '학회'],
  ['patent', '특허'],
  ['project', '과제'],
]
const LABEL = Object.fromEntries(PUB_TYPES)

// 연·월 내림차순. 월이 없는 항목은 같은 해의 뒤로.
export function sortPubs(items) {
  return [...items].sort((a, b) => (b.year || 0) - (a.year || 0) || (b.month || 0) - (a.month || 0))
}

function bibtex(p) {
  const first = String(p.authors || 'anon').split(/[,&]| and /)[0].trim().split(/\s+/).pop().toLowerCase().replace(/[^a-z0-9]/g, '') || 'anon'
  const kind = p.type === 'journal' ? 'article' : p.type === 'conference' ? 'inproceedings' : 'misc'
  const venueKey = p.type === 'journal' ? 'journal' : p.type === 'conference' ? 'booktitle' : 'howpublished'
  const f = [
    ['title', p.title],
    ['author', String(p.authors || '').replace(/\s*,\s*/g, ' and ')],
    [venueKey, p.venue],
    ['year', p.year],
    ['month', p.month],
    ['doi', p.doi],
    ['url', p.url],
  ].filter(([, v]) => v !== undefined && v !== null && v !== '')
  return `@${kind}{${first}${p.year || ''},\n${f.map(([k, v]) => `  ${k} = {${v}}`).join(',\n')}\n}`
}

function PubLinks({ p }) {
  const doi = p.doi ? safeUrl(/^https?:/i.test(p.doi) ? p.doi : `https://doi.org/${p.doi}`) : null
  const links = [['DOI', doi], ['PDF', safeUrl(p.pdf)], ['Code', safeUrl(p.code)], ['Link', safeUrl(p.url)]].filter(([, u]) => u)
  return (
    <div className="pub-links">
      {links.map(([l, u]) => <a key={l} href={u} {...EXTERNAL} className="tag-link">{l}</a>)}
      {(p.type === 'journal' || p.type === 'conference') && (
        <button className="tag-link" onClick={() => copyText(bibtex(p))} aria-label={`${p.title} BibTeX 복사`}>
          <Icon name="copy" size={13} /> BibTeX
        </button>
      )}
    </div>
  )
}

const FIELDS = [
  { name: 'type', label: '분류', type: 'select', options: PUB_TYPES },
  { name: 'title', label: '제목', required: true },
  { name: 'authors', label: '저자', hint: '쉼표로 구분' },
  { name: 'venue', label: '저널·학회·기관' },
  { name: 'year', label: '연도', type: 'number', required: true },
  { name: 'month', label: '월 (모르면 비우기)', type: 'number' },
  { name: 'description', label: '설명', type: 'textarea' },
  { name: 'doi', label: 'DOI', hint: '10.xxxx/… 또는 주소' },
  { name: 'pdf', label: 'PDF 주소' },
  { name: 'code', label: '코드 주소' },
  { name: 'url', label: '링크' },
  { name: 'highlight', label: '하이라이트 (홈에서 먼저 보여요)', type: 'checkbox' },
]
const clean = (v) => {
  const o = { ...v, year: Number(v.year) || undefined, month: Number(v.month) || undefined }
  Object.keys(o).forEach((k) => { if (o[k] === '' || o[k] === undefined) delete o[k] })
  return o
}

function PubAdmin({ editing, setEditing, removing, setRemoving }) {
  const [busy, setBusy] = useState(false)
  return (
    <>
      {editing && (
        <FormModal wide title={editing.id ? '실적 수정' : '실적 추가'} fields={FIELDS} initial={editing} onClose={() => setEditing(null)}
          onSubmit={async (v) => {
            const item = clean({ ...v, id: editing.id || newId('p') })
            await saveSiteData('publications', (latest) => {
              const items = [...(latest.items || [])]
              const i = items.findIndex((x) => x.id === item.id)
              if (i >= 0) items[i] = item
              else items.push(item)
              return { ...latest, items }
            }, `연구 실적 ${editing.id ? '수정' : '추가'}: ${item.title}`)
            setEditing(null)
          }} />
      )}
      {removing && (
        <Confirm title="실적 삭제" danger okLabel="삭제" busy={busy} message={`「${removing.title}」을(를) 지울까요?`} onClose={() => setRemoving(null)}
          onOk={async () => {
            setBusy(true)
            try {
              await saveSiteData('publications', (latest) => ({ ...latest, items: (latest.items || []).filter((x) => x.id !== removing.id) }), `연구 실적 삭제: ${removing.title}`)
              setRemoving(null)
            } finally { setBusy(false) }
          }} />
      )}
    </>
  )
}

export default function Publications() {
  const st = useSiteData('publications')
  const [editing, setEditing] = useState(null)
  const [removing, setRemoving] = useState(null)
  const [sp, setSp] = useSearchParams()
  const type = LABEL[sp.get('type')] ? sp.get('type') : 'all'
  const items = st.data?.items || []
  const shown = sortPubs(type === 'all' ? items : items.filter((i) => i.type === type))

  return (
    <Page title="연구 실적">
      <AdminOnly>
        <div className="admin-bar"><button className="btn" onClick={() => setEditing({ type: type === 'all' ? 'journal' : type, year: new Date().getFullYear() })} aria-label="실적 추가">실적 추가</button></div>
        <PubAdmin editing={editing} setEditing={setEditing} removing={removing} setRemoving={setRemoving} />
      </AdminOnly>
      <div className="tabs" role="tablist" aria-label="실적 분류">
        {[['all', '전체'], ...PUB_TYPES].map(([t, l]) => (
          <button key={t} role="tab" aria-selected={type === t} className={`tab${type === t ? ' active' : ''}`}
            onClick={() => setSp(t === 'all' ? {} : { type: t })}>
            {l} <span className="tab-count">{t === 'all' ? items.length : items.filter((i) => i.type === t).length}</span>
          </button>
        ))}
      </div>
      <Card>
        {st.status === 'loading' && <Empty>불러오고 있어요.</Empty>}
        {st.status === 'error' && <Empty>데이터를 불러오지 못했어요. 잠시 뒤 새로고침해 주세요.</Empty>}
        {st.status === 'ok' && !shown.length && <Empty>아직 등록된 실적이 없어요.</Empty>}
        <ul className="pub-list">
          {shown.map((p) => (
            <li key={p.id} className="pub">
              <div className="pub-meta">
                <span className="chip small">{LABEL[p.type] || '기타'}</span>
                <span className="muted-inline">{p.year}{p.month ? `.${String(p.month).padStart(2, '0')}` : ''}</span>
                {p.highlight && <span className="star" aria-label="하이라이트">★</span>}
              </div>
              <strong className="pub-title">{p.title}</strong>
              {p.authors && <p className="pub-authors">{p.authors}</p>}
              {p.venue && <p className="pub-venue">{p.venue}</p>}
              {p.description && <p className="muted">{p.description}</p>}
              <PubLinks p={p} />
              <AdminOnly>
                <div className="admin-row">
                  <button className="tag-link" onClick={() => setEditing({ ...p })} aria-label={`${p.title} 수정`}>수정</button>
                  <button className="tag-link danger" onClick={() => setRemoving(p)} aria-label={`${p.title} 삭제`}>삭제</button>
                </div>
              </AdminOnly>
            </li>
          ))}
        </ul>
      </Card>
    </Page>
  )
}
