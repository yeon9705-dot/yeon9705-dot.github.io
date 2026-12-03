// 글쓰기 화면 (관리자). /write = 새 글, /write/:id = 기존 글 수정
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useBlocker, useNavigate } from 'react-router-dom'
import { useEditor, EditorContent } from '@tiptap/react'
import DOMPurify from 'dompurify'
import { buildExtensions, flattenPastedLists } from './extensions.js'
import Toolbar from './Toolbar.jsx'
import TableToolbar from './TableToolbar.jsx'
import DividerPopover from './DividerPopover.jsx'
import Modal from '../components/Modal.jsx'
import { Confirm } from '../components/Modal.jsx'
import { toast } from '../components/ui.jsx'
import { CATEGORIES } from '../config.js'
import { saveDraft, loadDraft, clearDraft } from '../lib/drafts.js'
import { exportJson, exportMarkdown, parseJson, parseMarkdown, readFile, readDataUrl } from '../lib/exportImport.js'
import { enqueue } from '../lib/saveQueue.js'
import { trashPost } from '../lib/trashQueue.js'
import { isTomb, clearTomb } from '../lib/tombstones.js'
import VisibilitySwitch from '../components/VisibilitySwitch.jsx'
import { editorImageSrc } from '../lib/image.js'
import { attachImageDrag } from './imageDrag.js'
import MathRibbon from './math/MathRibbon.jsx'
import { useActiveMath } from './math/mathStore.js'

const imageFiles = (list) => [...(list || [])].filter((f) => f.type.startsWith('image/'))

const newPostId = () => {
  const d = new Date()
  const ymd = `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`
  return `${ymd}-${Math.random().toString(36).slice(2, 6)}`
}
const isNewPost = (post) => !post
const splitTags = (s) => String(s || '').split(',').map((x) => x.trim()).filter(Boolean)

function counts(text) {
  const all = text.replace(/\n/g, '').length
  const noSpace = text.replace(/\s/g, '').length
  return { all, noSpace, minutes: Math.max(1, Math.ceil(noSpace / 500)) }
}

export default function EditorPage({ post }) {
  const nav = useNavigate()
  const isNew = !post
  const draftKey = isNew ? 'new' : `post:${post.id}`
  const [title, setTitle] = useState(post?.title || '')
  const [category, setCategory] = useState(post?.category || CATEGORIES[0])
  const [tags, setTags] = useState((post?.tags || []).join(', '))
  // 공개 범위: 새 글은 공개가 기본. 처음 불러올 때의 범위는 전환 처리(비공개 사본 지우기 등)에 써요.
  const [isPublic, setIsPublic] = useState(post ? post.isPublic !== false : true)
  const wasPrivate = useRef(post?.isPublic === false)
  const idRef = useRef(post?.id || newPostId()) // 새 글도 첫 저장 뒤 같은 id를 계속 써요
  const savedOnce = useRef(!isNewPost(post))
  const [baseline, setBaseline] = useState(null) // 마지막으로 발행(또는 불러온) 상태
  const [draft, setDraft] = useState(null) // 복구 안내용
  const [linkOpen, setLinkOpen] = useState(false)
  const [linkUrl, setLinkUrl] = useState('')
  const [divider, setDivider] = useState(null)
  const [tablePos, setTablePos] = useState(null)
  const [askDelete, setAskDelete] = useState(false)
  const [, force] = useState(0)
  const [ready, setReady] = useState(false)
  const leaving = useRef(false)
  const paper = useRef(null)
  const outer = useRef(null)
  const insertRef = useRef(async () => {})
  const activeMath = useActiveMath()
  const saveRef = useRef(() => {})
  const linkRef = useRef(() => {})
  const [painterMsg, setPainterMsg] = useState(null)

  const editor = useEditor({
    extensions: useMemo(() => buildExtensions({ onSave: () => saveRef.current(), onLink: () => linkRef.current() }), []),
    content: post?.html || '<p></p>',
    shouldRerenderOnTransaction: true,
    immediatelyRender: false,
    onCreate: () => setReady(true),
    editorProps: {
      attributes: { class: 'post-body editor-body', 'aria-label': '본문' },
      transformPastedHTML: (html) => flattenPastedLists(html),
      // 사진 붙여넣기·끌어 놓기: 원본 그대로(SVG는 PNG로)
      handlePaste: (view, e) => {
        const files = imageFiles(e.clipboardData?.files)
        if (!files.length) return false
        e.preventDefault()
        insertRef.current(files)
        return true
      },
      handleDrop: (view, e) => {
        const files = imageFiles(e.dataTransfer?.files)
        if (!files.length) return false
        e.preventDefault()
        const hit = view.posAtCoords({ left: e.clientX, top: e.clientY })
        insertRef.current(files, hit?.pos)
        return true
      },
      handleDOMEvents: {
        dblclick: (view, e) => {
          const hr = e.target.closest?.('hr')
          if (!hr) return false
          const pos = view.posAtDOM(hr, 0)
          const r = hr.getBoundingClientRect()
          const pr = paper.current.getBoundingClientRect()
          setDivider({ pos, x: r.left - pr.left + r.width / 2 - 110, y: r.bottom - pr.top + 6 })
          return true
        },
      },
    },
  })

  const ok = ready && editor && !editor.isDestroyed
  const snapshot = useCallback(() => JSON.stringify({ title, category, tags, isPublic, html: ok ? editor.getHTML() : '' }), [title, category, tags, isPublic, editor, ok])

  // 서식 복사 안내: 툴바 아래 가운데에 1.8초
  useEffect(() => {
    if (!ok) return
    let timer
    const on = (m) => {
      clearTimeout(timer)
      setPainterMsg({ ...m, id: Date.now() })
      timer = setTimeout(() => setPainterMsg(null), 1800)
    }
    editor.on('formatPainter', on)
    return () => { editor.off('formatPainter', on); clearTimeout(timer) }
  }, [ok, editor])

  // 처음 상태 = 기준선
  useEffect(() => {
    if (ok && baseline === null) setBaseline(snapshot())
  }, [ok, baseline, snapshot])

  // 임시저장 복구 안내
  useEffect(() => {
    let alive = true
    loadDraft(draftKey).then((d) => {
      if (!alive || !d) return
      if ((d.html ?? '') !== (post?.html || '<p></p>') || (d.title ?? '') !== (post?.title || '')) setDraft(d)
    })
    return () => { alive = false }
  }, [draftKey, post])

  const dirty = ok && baseline !== null && snapshot() !== baseline

  // 2초마다 임시저장 (바뀐 게 있을 때만). 저장 제출·나가기 중이거나 영구 삭제된 글이면 하지 않아요
  const lastSaved = useRef('')
  const autoOff = useRef(false)
  const draftWrite = useRef(Promise.resolve())
  useEffect(() => {
    if (!ok) return undefined
    const t = setInterval(() => {
      if (autoOff.current || leaving.current || isTomb(idRef.current)) return
      const s = snapshot()
      if (s !== baseline && s !== lastSaved.current && !draft) {
        lastSaved.current = s
        draftWrite.current = saveDraft(draftKey, JSON.parse(s)).catch(() => {})
      }
    }, 2000)
    return () => clearInterval(t)
  }, [ok, snapshot, baseline, draftKey, draft])
  // 자동 임시저장을 멈추고, 쓰는 중인 임시저장이 끝난 뒤 지워요 (늦게 끝난 쓰기가 되살리지 않게)
  async function dropDraft({ resume = false } = {}) {
    autoOff.current = true
    try { await draftWrite.current } catch (e) { /* 무시 */ }
    await clearDraft(draftKey).catch(() => {})
    if (resume) autoOff.current = false
  }

  // 임시저장 (이 브라우저에만)
  async function saveLocal() {
    const s = snapshot()
    lastSaved.current = s
    const where = await saveDraft(draftKey, JSON.parse(s))
    toast(where === 'idb' ? '임시저장했어요 (브라우저 DB)' : '임시저장했어요')
  }
  // Ctrl+S: 공개 글은 임시저장만, 비공개 글은 비공개 저장(에디터에 머묾)
  saveRef.current = async () => {
    if (isPublic) return saveLocal()
    if (save({ stay: true })) toast('비공개 저장을 시작했어요')
    return undefined
  }
  linkRef.current = () => {
    setLinkUrl(editor?.getAttributes('link').href || '')
    setLinkOpen(true)
  }

  // 표 미니 툴바 위치
  useEffect(() => {
    if (!ok) return
    if (!editor.isActive('table')) { if (tablePos) setTablePos(null); return }
    const { node } = editor.view.domAtPos(editor.state.selection.from)
    const el = (node.nodeType === 3 ? node.parentElement : node)?.closest('table')
    if (!el || !paper.current) return
    const r = el.getBoundingClientRect()
    const pr = paper.current.getBoundingClientRect()
    const next = { x: Math.round(r.left - pr.left), y: Math.round(r.top - pr.top - 40) }
    if (!tablePos || tablePos.x !== next.x || tablePos.y !== next.y) setTablePos(next)
  })

  // 새로고침·창 닫기 경고
  useEffect(() => {
    const on = (e) => { if (dirty && !leaving.current) { e.preventDefault(); e.returnValue = '' } }
    window.addEventListener('beforeunload', on)
    return () => window.removeEventListener('beforeunload', on)
  }, [dirty])

  // 저장하지 않고 다른 페이지로 이동하면 확인
  const blocker = useBlocker(({ currentLocation, nextLocation }) => !!dirty && !leaving.current && currentLocation.pathname !== nextLocation.pathname)

  async function insertImages(files, at) {
    for (const f of imageFiles(files)) {
      const src = await editorImageSrc(await readDataUrl(f))
      const c = editor.chain().focus()
      if (typeof at === 'number') c.insertContentAt(at, { type: 'image', attrs: { src, width: '100%' } }).run()
      else c.setImage({ src, width: '100%' }).run()
      at = undefined
    }
  }
  insertRef.current = insertImages

  // 사진 드래그 범위 선택·이동
  useEffect(() => {
    if (!ok || !outer.current || !paper.current) return undefined
    return attachImageDrag(editor, outer.current, paper.current)
  }, [ok, editor])

  function applyLink() {
    const url = linkUrl.trim()
    const c = editor.chain().focus().extendMarkRange('link')
    if (!url) c.unsetLink().run()
    else if (!/^https?:\/\//i.test(url)) { toast('http:// 또는 https:// 로 시작하는 주소만 넣을 수 있어요'); return }
    else c.setLink({ href: url }).run()
    setLinkOpen(false)
  }

  // 저장: 대기열에 넣고 바로 글 화면으로 (커밋은 뒤에서). stay면 에디터에 머묾(Ctrl+S 비공개 저장).
  const createdAt = useRef(post?.createdAt || null)
  function save({ stay = false } = {}) {
    if (!title.trim()) { toast('제목을 입력해 주세요'); return false }
    // 다른 탭에서 영구 삭제한 글: 저장하지 않고 임시저장본도 그대로 둬요
    if (isTomb(idRef.current)) { toast('영구 삭제된 글이라 저장하지 않았어요'); return false }
    const now = new Date().toISOString()
    if (!createdAt.current) createdAt.current = now
    const p = {
      ...(post || {}),
      id: idRef.current,
      title: title.trim(),
      category,
      tags: splitTags(tags),
      createdAt: createdAt.current,
      updatedAt: now,
      draft: false,
      isPublic,
      html: editor.getHTML(),
    }
    enqueue('save', p, { wasPrivate: wasPrivate.current, isNew: !savedOnce.current })
    savedOnce.current = true
    wasPrivate.current = !isPublic // 다음 저장 기준
    if (stay) {
      lastSaved.current = snapshot()
      dropDraft({ resume: true })
      setBaseline(snapshot())
      return true
    }
    leaving.current = true
    dropDraft()
    toast(isPublic ? '저장을 시작했어요. 방문자 화면에는 1~2분 뒤 보여요' : '비공개 저장을 시작했어요')
    nav(`/journal/${encodeURIComponent(p.id)}`)
    return true
  }

  function remove() {
    leaving.current = true
    trashPost(post) // 화면은 바로 바뀌고 커밋은 뒤에서
    dropDraft()
    toast('휴지통으로 옮겼어요')
    nav('/journal')
  }
  const saveLabel = !isPublic ? '비공개 저장' : (!savedOnce.current || wasPrivate.current) ? '공개 게시' : '수정 발행'

  async function importFile(file) {
    try {
      const text = await readFile(file)
      if (/\.json$/i.test(file.name)) {
        const p = parseJson(text)
        if (p.id != null) clearTomb(p.id) // 영구 삭제한 글을 백업에서 다시 불러오면 기록을 지워요
        setTitle(p.title || '')
        if (p.category) setCategory(p.category)
        setTags((p.tags || []).join(', '))
        editor.commands.setContent(DOMPurify.sanitize(p.html, { FORBID_TAGS: ['style', 'script'] }))
      } else {
        const { title: t, html } = parseMarkdown(text)
        if (t && !title) setTitle(t)
        editor.commands.setContent(html)
      }
      toast('불러왔어요')
      force((n) => n + 1)
    } catch (e) {
      toast(e.message || '불러오지 못했어요')
    }
  }

  const current = () => ({ ...(post || {}), title, category, tags: splitTags(tags), html: editor.getHTML() })
  const c = counts(ok ? editor.getText({ blockSeparator: '\n' }) : '')

  return (
    <div className="editor-page">
      {draft && (
        <div className="card recover" role="status">
          <span>임시저장된 글이 있어요 ({new Date(draft.savedAt).toLocaleString('ko-KR')}). 불러올까요?</span>
          <div className="admin-row">
            <button className="btn primary" aria-label="임시저장 불러오기" onClick={() => {
              setTitle(draft.title || ''); if (draft.category) setCategory(draft.category); setTags(draft.tags || '')
              editor.commands.setContent(draft.html || '<p></p>'); setDraft(null)
            }}>불러오기</button>
            <button className="btn" aria-label="임시저장 버리기" onClick={() => { clearDraft(draftKey); setDraft(null) }}>버리기</button>
          </div>
        </div>
      )}
      <div className="editor-meta">
        <input className="title-input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="제목 (연구 노트는 261130처럼 날짜로 시작하면 날짜순 정렬)" aria-label="제목" />
        <div className="meta-row">
          <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="카테고리">
            {[...new Set([...CATEGORIES, category])].map((x) => <option key={x} value={x}>{x}</option>)}
          </select>
          <input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="태그 (쉼표로 구분)" aria-label="태그" />
          <VisibilitySwitch value={isPublic} onChange={setIsPublic} />
        </div>
      </div>
      <div className="toolbar-wrap">
        {activeMath ? <MathRibbon /> : <Toolbar editor={ok ? editor : null} onLink={() => linkRef.current()} onImage={insertImages} />}
        {painterMsg && <div key={painterMsg.id} className={`painter-hint${painterMsg.kind === 'none' ? ' warn' : ''}`} role="status" aria-live="polite">{painterMsg.text}</div>}
      </div>
      <div className="paper-outer" ref={outer}>
        <div className="paper" ref={paper}>
          <EditorContent editor={editor} />
          {tablePos && <TableToolbar editor={editor} pos={tablePos} />}
          {divider && <DividerPopover editor={editor} at={divider} onClose={() => setDivider(null)} />}
        </div>
      </div>
      <div className="editor-foot">
        <span className="muted-inline" aria-live="polite">글자 수 {c.all.toLocaleString()} (공백 제외 {c.noSpace.toLocaleString()}) · 약 {c.minutes}분</span>
        <div className="foot-actions">
          <label className="btn" aria-label="백업 파일 불러오기">불러오기
            <input type="file" accept=".json,.md,.markdown,.txt" hidden onChange={(e) => { if (e.target.files[0]) importFile(e.target.files[0]); e.target.value = '' }} />
          </label>
          <button className="btn" onClick={() => exportJson(current())} aria-label="JSON으로 내보내기">JSON</button>
          <button className="btn" onClick={() => exportMarkdown(current())} aria-label="Markdown으로 내보내기">MD</button>
          <button className="btn" onClick={saveLocal} aria-label="임시저장">임시저장</button>
          {!isNew && <button className="btn danger-outline" onClick={() => setAskDelete(true)} aria-label="글 삭제">삭제</button>}
          <button className="btn primary" onClick={() => save()} aria-label={saveLabel}>{saveLabel}</button>
        </div>
      </div>

      {linkOpen && (
        <Modal title="링크" onClose={() => setLinkOpen(false)} footer={
          <>
            <button className="btn" onClick={() => { setLinkUrl(''); editor.chain().focus().extendMarkRange('link').unsetLink().run(); setLinkOpen(false) }} aria-label="링크 없애기">없애기</button>
            <button className="btn primary" onClick={applyLink} aria-label="링크 넣기">넣기</button>
          </>
        }>
          <form className="form" onSubmit={(e) => { e.preventDefault(); applyLink() }}>
            <label className="field"><span>주소</span><input value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} placeholder="https://" aria-label="링크 주소" /></label>
          </form>
        </Modal>
      )}
      {blocker.state === 'blocked' && (
        <Modal title="저장하지 않은 내용이 있어요" onClose={() => blocker.reset()} footer={
          <>
            <button className="btn" onClick={async () => { leaving.current = true; await dropDraft(); blocker.proceed() }} aria-label="저장 안 하고 나가기">저장 안 하고 나가기</button>
            <button className="btn" onClick={() => blocker.reset()} aria-label="계속 쓰기">계속 쓰기</button>
            <button className="btn primary" onClick={async () => { await saveRef.current(); leaving.current = true; blocker.proceed() }} aria-label="저장하고 나가기">저장하고 나가기</button>
          </>
        }>
          <p className="muted">지금 나가면 발행하지 않은 내용이 사라져요. 「저장하고 나가기」는 이 브라우저에 임시저장해요.</p>
        </Modal>
      )}
      {askDelete && (
        <Confirm title="휴지통으로 이동" danger okLabel="휴지통으로" onOk={remove} onClose={() => setAskDelete(false)}
          message={`「${post.title}」을(를) 휴지통으로 옮길까요? 휴지통에서 30일 동안 보관된 뒤 자동으로 영구 삭제돼요.${post.isPublic === false ? '' : ' 방문자 화면에서는 1~2분 뒤 사라져요.'}`} />
      )}
    </div>
  )
}
