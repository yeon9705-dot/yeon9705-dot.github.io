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
import Modal, { Confirm } from '../components/Modal.jsx'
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
  const [mathItems, setMathItems] = useState(null)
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

  // 네이버 블로그용 복사: 서식은 인라인으로. 사진은 「[사진 n]」 표시만(어디에도 올리지 않음)
  // 수식: 공개 글은 그림을 공개 저장소에 올려 함께 붙고, 비공개 글은 아무것도 올리지 않고 하나씩 복사하는 창을 띄워요
  async function copyNaver() {
    if (!body.current) return
    setCopying(true)
    try {
      const { copyForNaver } = await import('../lib/naverCopy.js')
      const r = await copyForNaver(body.current, { isPublic: post.isPublic !== false })
      const parts = []
      if (r.math && !r.items.length) parts.push(`수식 ${r.math}개는 그림`)
      if (r.items.length) parts.push(`수식 ${r.items.length}개는 [수식 n] 표시`)
      if (r.photos) parts.push(`사진 ${r.photos}장은 [사진 n] 표시`)
      toast(`네이버 블로그용으로 복사했어요. 네이버 글쓰기 본문에 붙여 넣으세요${parts.length ? ` (${parts.join(', ')})` : ''}`)
      if (r.items.length) setMathItems(r.items)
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
              <button className="tag-link" onClick={copyNaver} disabled={copying} aria-label="네이버 블로그용으로 복사">{copying ? '복사 중…' : '네이버용 복사'}</button>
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
      {mathItems && <NaverMath items={mathItems} onClose={() => setMathItems(null)} />}
      {askPublic && (
        <Confirm title="공개로 바꾸기" okLabel="공개" onOk={() => { setAskPublic(false); setVisibility(true) }} onClose={() => setAskPublic(false)}
          message="공개로 바꾸면 누구나 볼 수 있고, 나중에 다시 비공개로 바꿔도 Git 기록에 남아요." />
      )}
    </Page>
  )
}

// 비공개 글의 수식: 하나씩 그림으로 복사해 네이버의 [수식 n] 자리에 붙여 넣어요 (네이버가 직접 올려요)
function NaverMath({ items, onClose }) {
  async function copy(it, kind) {
    try {
      if (kind === 'tex') await navigator.clipboard.writeText(it.tex)
      else {
        const { copyImage } = await import('../lib/naverCopy.js')
        await copyImage(it.src)
      }
      toast(`${it.label} ${kind === 'tex' ? 'TeX' : '그림'}을 복사했어요. 네이버의 [${it.label}] 자리에 붙여 넣으세요`)
    } catch (e) {
      toast(`복사하지 못했어요: ${e?.message || e}`)
    }
  }
  return (
    <Modal title="수식 붙여 넣기" onClose={onClose} wide>
      <p className="naver-math-note">비공개 글이라 수식 그림을 어디에도 올리지 않았어요. 네이버에 본문을 붙여 넣은 뒤, [수식 n] 표시를 지우고 그 자리에 아래 그림을 하나씩 붙여 넣으세요.</p>
      <ul className="naver-math">
        {items.map((it) => (
          <li key={it.label}>
            <strong>{it.label}</strong>
            <img src={it.src} alt={it.tex} width={it.width} height={it.height} />
            <span className="naver-math-btns">
              <button className="btn" onClick={() => copy(it, 'img')} aria-label={`${it.label} 그림 복사`}>그림 복사</button>
              <button className="btn" onClick={() => copy(it, 'tex')} aria-label={`${it.label} TeX 복사`}>TeX 복사</button>
            </span>
          </li>
        ))}
      </ul>
    </Modal>
  )
}
