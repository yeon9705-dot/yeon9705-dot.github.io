import { useSearchParams } from 'react-router-dom'
import Page, { Card, Empty } from '../components/Page.jsx'
import { useSiteData } from '../lib/siteData.js'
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

export default function Publications() {
  const st = useSiteData('publications')
  const [sp, setSp] = useSearchParams()
  const type = LABEL[sp.get('type')] ? sp.get('type') : 'all'
  const items = st.data?.items || []
  const shown = sortPubs(type === 'all' ? items : items.filter((i) => i.type === type))

  return (
    <Page title="연구 실적">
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
            </li>
          ))}
        </ul>
      </Card>
    </Page>
  )
}
