import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import Page, { Card, Empty } from '../components/Page.jsx'
import PostListItem from '../components/PostListItem.jsx'
import { usePosts } from '../lib/store.js'
import { listPosts, sortPosts, plainText } from '../lib/posts.js'
import { useAdmin } from '../lib/admin.js'
import { CATEGORIES } from '../config.js'
import { Icon } from '../components/ui.jsx'
import TrashModal from '../components/TrashModal.jsx'
import { useTrashPosts } from '../lib/privateNotes.js'

const PER = 10
const plain = (html) => plainText(html).toLowerCase()

// 제목·본문·태그 검색. 공백으로 나눈 단어가 모두 있어야 해요(AND).
function matches(p, q) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  if (!words.length) return true
  const hay = `${p.title || ''} ${(p.tags || []).join(' ')} ${plain(p.html)}`.toLowerCase()
  return words.every((w) => hay.includes(w))
}

// 1 2 3 … 10 형태의 페이지 번호
function pageList(cur, total) {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1)
  const set = new Set([1, total, cur - 1, cur, cur + 1])
  const nums = [...set].filter((n) => n >= 1 && n <= total).sort((a, b) => a - b)
  const out = []
  nums.forEach((n, i) => {
    if (i && n - nums[i - 1] > 1) out.push('…')
    out.push(n)
  })
  return out
}

export default function JournalList() {
  const st = usePosts()
  const [sp, setSp] = useSearchParams()
  const cat = sp.get('cat') || ''
  const q = sp.get('q') || ''
  const [input, setInput] = useState(q)
  useEffect(() => setInput(q), [q])

  const admin = useAdmin().status === 'admin'
  const trash = useTrashPosts()
  const [trashOpen, setTrashOpen] = useState(false)
  const all = sortPosts(listPosts(st.posts, admin))
  const cats = [...CATEGORIES, ...new Set(all.map((p) => p.category).filter((c) => c && !CATEGORIES.includes(c)))]
  const filtered = all.filter((p) => (!cat || p.category === cat) && matches(p, q))
  const total = Math.max(1, Math.ceil(filtered.length / PER))
  const page = Math.min(Math.max(1, parseInt(sp.get('page') || '1', 10) || 1), total)
  const shown = filtered.slice((page - 1) * PER, page * PER)

  const update = (next) => {
    const o = { cat, q, page: String(page), ...next }
    Object.keys(o).forEach((k) => { if (!o[k] || (k === 'page' && o[k] === '1')) delete o[k] })
    setSp(o)
  }
  const goPage = (n) => {
    update({ page: String(n) })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <Page title="연구 일지">
      {admin && (
        <div className="trash-bar">
          <button className="btn" onClick={() => setTrashOpen(true)} aria-label={`휴지통 열기 (${trash.length}개)`}>🗑 휴지통 {trash.length}</button>
        </div>
      )}
      {trashOpen && <TrashModal onClose={() => setTrashOpen(false)} />}
      <form className="search" role="search" onSubmit={(e) => { e.preventDefault(); update({ q: input.trim(), page: '1' }) }}>
        <Icon name="search" />
        <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="제목, 본문, 태그 검색 (공백 = 모두 포함)" aria-label="연구 일지 검색" />
        {q && <button type="button" className="icon-btn plain" aria-label="검색어 지우기" onClick={() => { setInput(''); update({ q: '', page: '1' }) }}><Icon name="x" size={16} /></button>}
      </form>
      <div className="chips cat-chips">
        <button className={`chip-btn${!cat ? ' active' : ''}`} onClick={() => update({ cat: '', page: '1' })} aria-label="전체 카테고리">전체 <span>{all.length}</span></button>
        {cats.map((c) => (
          <button key={c} className={`chip-btn${cat === c ? ' active' : ''}`} onClick={() => update({ cat: c, page: '1' })} aria-label={`${c} 카테고리`}>
            {c} <span>{all.filter((p) => p.category === c).length}</span>
          </button>
        ))}
      </div>
      <Card className="list-card">
        {st.status === 'loading' && <Empty>불러오고 있어요.</Empty>}
        {st.status === 'error' && <Empty>데이터를 불러오지 못했어요. 잠시 뒤 새로고침해 주세요.</Empty>}
        {st.status === 'ok' && !shown.length && <Empty>{q || cat ? '조건에 맞는 글이 없어요.' : '아직 공개된 연구 일지가 없어요.'}</Empty>}
        <ul className="post-list">{shown.map((p) => <PostListItem key={p.id} post={p} pending={st.pendingIds.has(String(p.id))} saving={st.savingIds.has(String(p.id))} />)}</ul>
      </Card>
      {total > 1 && (
        <nav className="pager" aria-label="페이지">
          <button className="icon-btn" disabled={page === 1} onClick={() => goPage(page - 1)} aria-label="이전 페이지"><Icon name="left" /></button>
          {pageList(page, total).map((n, i) =>
            n === '…' ? <span key={`e${i}`} className="pager-gap">…</span> : (
              <button key={n} className={`pager-num${n === page ? ' active' : ''}`} onClick={() => goPage(n)} aria-label={`${n}페이지`} aria-current={n === page ? 'page' : undefined}>{n}</button>
            ),
          )}
          <button className="icon-btn" disabled={page === total} onClick={() => goPage(page + 1)} aria-label="다음 페이지"><Icon name="right" /></button>
        </nav>
      )}
    </Page>
  )
}
