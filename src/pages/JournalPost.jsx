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
import VisibilitySwitch from '../components/VisibilitySwitch.jsx'
import { usePosts } from '../lib/store.js'
import { useAdmin } from '../lib/admin.js'
import { enqueue } from '../lib/saveQueue.js'
import { trashPost } from '../lib/trashQueue.js'
import { listPosts, sortPosts, formatDate } from '../lib/posts.js'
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
  const admin = useAdmin().status === 'admin'
  const [askDelete, setAskDelete] = useState(false)
  const [askPublic, setAskPublic] = useState(false)
  const [copying, setCopying] = useState(false)
  const [askPhotos, setAskPhotos] = useState(0)
  const list = useMemo(() => sortPosts(listPosts(st.posts, admin)), [st.posts, admin])
  const idx = list.findIndex((p) => String(p.id) === id)
  const post = idx >= 0 ? list[idx] : null
  const clean = useMemo(() => (post ? sanitize(post.html) : ''), [post])
  const body = useRef(null)
  const [headings, setHeadings] = useState([])
  const [images, setImages] = useState([])
  const [lb, setLb] = useState(-1)

  useEffect(() => {
    if (post) document.title = `${post.title} · ${SITE.name}`
    else if (!admin && st.status === 'ok') document.title = `연구 일지 · ${SITE.name}`
  }, [post, admin, st.status])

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

  // 네이버 블로그용 복사: 서식은 인라인으로, 수식은 그림으로(공개 저장소에 올림), 사진은 사이트 전체 주소로
  // 비공개 글의 사진은 data:로 들어 있어 네이버가 버려요 → 공개 저장소에 올려도 되는지 먼저 물어요
  function startCopyNaver() {
    if (!body.current) return
    const n = [...body.current.querySelectorAll('img')].filter((im) => /^data:/i.test(im.getAttribute('src') || '')).length
    if (n) setAskPhotos(n)
    else copyNaver(false)
  }
  async function copyNaver(photos) {
    if (!body.current) return
    setCopying(true)
    try {
      const { copyForNaver } = await import('../lib/naverCopy.js')
      const r = await copyForNaver(body.current, { photos })
      const parts = []
      if (r.math) parts.push(`수식 ${r.math}개는 그림`)
      if (r.skipped) parts.push(`사진 ${r.skipped}장은 뺐어요`)
      toast(`네이버 블로그용으로 복사했어요. 네이버 글쓰기 본문에 붙여 넣으세요${parts.length ? ` (${parts.join(', ')})` : ''}`)
    } catch (e) {
      toast(`복사하지 못했어요: ${e?.message || e}`)
    } finally {
      setCopying(false)
    }
  }

  if (st.status === 'loading') return <Page><Card><Empty>불러오고 있어요.</Empty></Card></Page>
  if (!post) {
    if (!admin && st.status === 'ok') {
      // 방문자: 비공개 글과 지운 글을 구분할 수 없게, 제목 없이 같은 문구만 보여 줘요.
      return (
        <Page>
          <Card>
            <p className="private-note">비공개 연구 일지입니다</p>
            <p className="center"><Link to="/journal">연구 일지 목록으로</Link></p>
          </Card>
        </Page>
      )
    }
    return (
      <Page title="연구 일지">
        <Card>
          <Empty>{st.status === 'error' ? '데이터를 불러오지 못했어요. 잠시 뒤 새로고침해 주세요.' : '글을 찾을 수 없어요.'}</Empty>
          <p className="center"><Link to="/journal">연구 일지 목록으로</Link></p>
        </Card>
      </Page>
    )
  }

  const isPrivate = post.isPublic === false
  function doDelete() {
    trashPost(post) // 화면은 바로 바뀌고 커밋은 뒤에서
    toast('휴지통으로 옮겼어요')
    nav('/journal')
  }
  // 글 상세의 공개/비공개 전환: 내용은 그대로, 공개 범위만 바꿔 저장해요.
  function setVisibility(pub) {
    enqueue('save', { ...post, isPublic: pub, updatedAt: new Date().toISOString() }, { wasPrivate: isPrivate })
    toast(pub ? '공개로 바꾸고 있어요' : '비공개로 바꾸고 있어요. 공개본은 비공개 저장이 끝난 뒤 내려요')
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
            {isPrivate && <span className="badge-private" aria-label="비공개 글">🔒 비공개</span>}
            {st.savingIds.has(String(post.id)) ? <span className="badge-pending">저장 중</span>
              : st.pendingIds.has(String(post.id)) && <span className="badge-pending">배포 대기</span>}
          </div>
          <AdminOnly>
            <div className="admin-row">
              <VisibilitySwitch value={!isPrivate} onChange={(pub) => (pub ? setAskPublic(true) : setVisibility(false))} />
              <Link to={`/write/${encodeURIComponent(post.id)}`} className="tag-link" aria-label="이 글 수정">수정</Link>
              <button className="tag-link" onClick={startCopyNaver} disabled={copying} aria-label="네이버 블로그용으로 복사">{copying ? '복사 중…' : '네이버용 복사'}</button>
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
        <Confirm title="휴지통으로 이동" danger okLabel="휴지통으로" onOk={doDelete} onClose={() => setAskDelete(false)}
          message={`「${post.title}」을(를) 휴지통으로 옮길까요? 휴지통에서 30일 동안 보관된 뒤 자동으로 영구 삭제돼요.${post.isPublic === false ? '' : ' 방문자 화면에서는 1~2분 뒤 사라져요.'}`} />
      )}
      {askPhotos > 0 && (
        <Confirm title="네이버용 복사" okLabel="사진도 올리기" cancelLabel="사진 빼고 복사"
          onOk={() => { setAskPhotos(0); copyNaver(true) }}
          onCancel={() => { setAskPhotos(0); copyNaver(false) }}
          onClose={() => setAskPhotos(0)}
          message={`이 글의 사진 ${askPhotos}장은 비공개 저장소에만 있어서 네이버가 가져가지 못해요. 공개 저장소(public/naver)에 올리면 함께 붙어요. 올린 사진은 누구나 주소로 볼 수 있고 Git 기록에 남아요.`} />
      )}
      {askPublic && (
        <Confirm title="공개로 바꾸기" okLabel="공개" onOk={() => { setAskPublic(false); setVisibility(true) }} onClose={() => setAskPublic(false)}
          message="공개로 바꾸면 누구나 볼 수 있고, 나중에 다시 비공개로 바꿔도 Git 기록에 남아요." />
      )}
    </Page>
  )
}
