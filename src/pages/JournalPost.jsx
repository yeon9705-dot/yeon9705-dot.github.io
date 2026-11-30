import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import DOMPurify from 'dompurify'
import katex from 'katex'
import 'katex/dist/katex.min.css'
import Page, { Card, Empty } from '../components/Page.jsx'
import Toc from '../components/Toc.jsx'
import Lightbox from '../components/Lightbox.jsx'
import BackToTop from '../components/BackToTop.jsx'
import AdminOnly from '../components/AdminOnly.jsx'
import { Confirm } from '../components/Modal.jsx'
import { toast } from '../components/ui.jsx'
import { usePosts, markPending } from '../lib/store.js'
import { removePosts } from '../lib/publish.js'
import { visiblePosts, sortPosts, formatDate } from '../lib/posts.js'
import { SITE } from '../config.js'

// 링크는 http(s)·상대 주소만 남기고, 바깥 링크에는 새 창 + noreferrer
DOMPurify.addHook('afterSanitizeAttributes', (node) => {
  if (node.tagName === 'A' && node.hasAttribute('href')) {
    const href = node.getAttribute('href')
    let ok = false
    try {
      const u = new URL(href, window.location.origin)
      ok = u.protocol === 'http:' || u.protocol === 'https:'
      if (ok && u.origin !== window.location.origin) {
        node.setAttribute('target', '_blank')
        node.setAttribute('rel', 'noopener noreferrer')
      }
    } catch (e) { ok = false }
    if (!ok) node.removeAttribute('href')
  }
})

export function sanitize(html) {
  return DOMPurify.sanitize(String(html || ''), { FORBID_TAGS: ['style', 'script'], ADD_ATTR: ['target'] })
}

export default function JournalPost() {
  const { id } = useParams()
  const st = usePosts()
  const nav = useNavigate()
  const [askDelete, setAskDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const list = useMemo(() => sortPosts(visiblePosts(st.posts)), [st.posts])
  const idx = list.findIndex((p) => String(p.id) === id)
  const post = idx >= 0 ? list[idx] : null
  const clean = useMemo(() => (post ? sanitize(post.html) : ''), [post])
  const body = useRef(null)
  const [headings, setHeadings] = useState([])
  const [images, setImages] = useState([])
  const [lb, setLb] = useState(-1)

  useEffect(() => {
    if (post) document.title = `${post.title} · ${SITE.name}`
  }, [post])

  // 본문을 넣은 뒤: 수식 그리기, 소제목 id 붙이기, 사진 목록 만들기
  useEffect(() => {
    const el = body.current
    if (!el) return
    el.querySelectorAll('[data-type="math-inline"], [data-type="math-block"]').forEach((m) => {
      const tex = m.getAttribute('data-latex') || ''
      try {
        katex.render(tex, m, { displayMode: m.getAttribute('data-type') === 'math-block', throwOnError: false })
      } catch (e) {
        m.textContent = tex
      }
    })
    const hs = [...el.querySelectorAll('h2, h3')].map((h, i) => {
      h.id = `sec-${i + 1}`
      return { id: h.id, text: h.textContent.trim(), level: h.tagName === 'H2' ? 2 : 3 }
    })
    setHeadings(hs)
    const imgs = [...el.querySelectorAll('img')]
    setImages(imgs.map((im) => im.currentSrc || im.src))
    imgs.forEach((im, i) => {
      im.style.cursor = 'zoom-in'
      im.onclick = () => setLb(i)
    })
  }, [clean])

  if (st.status === 'loading') return <Page><Card><Empty>불러오고 있어요.</Empty></Card></Page>
  if (!post) {
    return (
      <Page title="연구 일지">
        <Card>
          <Empty>{st.status === 'error' ? '데이터를 불러오지 못했어요. 잠시 뒤 새로고침해 주세요.' : '글을 찾을 수 없어요.'}</Empty>
          <p className="center"><Link to="/journal">연구 일지 목록으로</Link></p>
        </Card>
      </Page>
    )
  }

  async function doDelete() {
    setDeleting(true)
    try {
      await removePosts([post.id], `글 삭제: ${post.title}`)
      markPending('remove', null, post.id)
      toast('삭제했어요. 방문자 화면에서는 1~2분 뒤 사라져요')
      nav('/journal')
    } catch (e) {
      toast(`삭제하지 못했어요: ${e.message}`)
      setDeleting(false)
    }
  }

  const newer = idx > 0 ? list[idx - 1] : null
  const older = idx < list.length - 1 ? list[idx + 1] : null

  return (
    <Page>
      <article className="card post">
        <header className="post-head">
          <Link to={`/journal?cat=${encodeURIComponent(post.category || '')}`} className="cat">{post.category}</Link>
          <h1 className="post-title">{post.title}</h1>
          <div className="post-row-meta">
            <span>{formatDate(post.createdAt)}</span>
            {post.updatedAt && post.updatedAt !== post.createdAt && <span>수정 {formatDate(post.updatedAt)}</span>}
            {(post.tags || []).map((t) => <Link key={t} to={`/journal?q=${encodeURIComponent(t)}`} className="tag">#{t}</Link>)}
            {st.pendingIds.has(String(post.id)) && <span className="badge-pending">배포 대기</span>}
          </div>
          <AdminOnly>
            <div className="admin-row">
              <Link to={`/write/${encodeURIComponent(post.id)}`} className="tag-link" aria-label="이 글 수정">수정</Link>
              <button className="tag-link danger" onClick={() => setAskDelete(true)} aria-label="이 글 삭제">삭제</button>
            </div>
          </AdminOnly>
        </header>
        <div className="post-body" ref={body} dangerouslySetInnerHTML={{ __html: clean }} />
      </article>
      <nav className="post-nav" aria-label="이전 글과 다음 글">
        {older ? (
          <Link to={`/journal/${encodeURIComponent(older.id)}`} className="card post-nav-item">
            <span className="muted-inline">이전 글</span><strong className="ellipsis">{older.title}</strong>
          </Link>
        ) : <span />}
        {newer ? (
          <Link to={`/journal/${encodeURIComponent(newer.id)}`} className="card post-nav-item right">
            <span className="muted-inline">다음 글</span><strong className="ellipsis">{newer.title}</strong>
          </Link>
        ) : <span />}
      </nav>
      <p className="center"><Link to="/journal">목록으로</Link></p>
      <Toc headings={headings} />
      <BackToTop />
      {lb >= 0 && images.length > 0 && <Lightbox images={images} index={lb} onIndex={setLb} onClose={() => setLb(-1)} />}
      {askDelete && (
        <Confirm title="글 삭제" danger okLabel="삭제" busy={deleting} onOk={doDelete} onClose={() => setAskDelete(false)}
          message={`「${post.title}」을(를) 지울까요? 다른 글에서 쓰지 않는 사진도 함께 지워져요.`} />
      )}
    </Page>
  )
}
