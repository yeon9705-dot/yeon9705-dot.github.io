// 상단 고정 툴바
import { useRef, useState } from 'react'
import { FONT_SIZES, LINE_HEIGHTS, DIVIDERS, insertDividerAndParagraph, rgb } from './extensions.js'
import { insertMath } from './math/mathNodes.js'
import { BLOCK_TYPES } from './blockTypes.js'

const COLORS = ['#191f28', '#4e5968', '#8b95a1', '#f04452', '#ff8a00', '#ffc342', '#00b386', '#3182f6', '#8b5cf6', '#ffffff']
const BG_COLORS = ['#fff4d6', '#ffe0e3', '#dff5ea', '#e8f3ff', '#efe7ff', '#f2f4f6', '#ffd43b', '#b2f2bb']

function Btn({ label, active, onClick, children, disabled }) {
  return (
    <button type="button" className={`tb-btn${active ? ' on' : ''}`} onMouseDown={(e) => e.preventDefault()} onClick={onClick} aria-label={label} title={label} aria-pressed={active ? 'true' : undefined} disabled={disabled}>
      {children}
    </button>
  )
}

function Palette({ label, colors, onPick, onReset, icon }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="tb-pop-wrap" onMouseLeave={() => setOpen(false)}>
      <Btn label={label} onClick={() => setOpen((v) => !v)}>{icon}</Btn>
      {open && (
        <div className="tb-pop palette" role="menu" aria-label={label}>
          {colors.map((c) => (
            <button key={c} type="button" className="swatch" style={{ background: c }} aria-label={`${label} ${c}`}
              onMouseDown={(e) => e.preventDefault()} onClick={() => { onPick(c); setOpen(false) }} />
          ))}
          <button type="button" className="swatch reset" aria-label={`${label} 기본값`} onMouseDown={(e) => e.preventDefault()} onClick={() => { onReset(); setOpen(false) }}>기본</button>
        </div>
      )}
    </div>
  )
}


export default function Toolbar({ editor, onLink, onImage }) {
  const fileRef = useRef(null)
  if (!editor) return null
  const ed = editor
  const ts = ed.getAttributes('textStyle')
  const block = (BLOCK_TYPES.find((b) => b.level && ed.isActive('heading', { level: b.level })) || BLOCK_TYPES[0]).value
  // 크기를 따로 지정하지 않은 줄은 문단 유형의 실제 보이는 크기를 보여 줘요 (소제목 1~3 = 19/15/13pt)
  const cur = ts.fontSize ? parseFloat(ts.fontSize) : BLOCK_TYPES.find((b) => b.value === block).pt
  const lh = ed.getAttributes('paragraph').lineHeight || ed.getAttributes('heading').lineHeight || '1.5'
  const size = (pt) => ed.chain().focus().setFontSize(`${pt}pt`).run()
  const step = (d) => {
    const i = FONT_SIZES.findIndex((s) => s >= cur)
    const k = Math.max(0, Math.min(FONT_SIZES.length - 1, (i < 0 ? FONT_SIZES.length - 1 : i) + d))
    size(FONT_SIZES[k])
  }

  return (
    <div className="toolbar" role="toolbar" aria-label="글쓰기 도구">
      <Btn label="실행 취소 (Ctrl+Z)" onClick={() => ed.chain().focus().undo().run()} disabled={!ed.can().undo()}>↶</Btn>
      <Btn label="다시 실행 (Ctrl+Y)" onClick={() => ed.chain().focus().redo().run()} disabled={!ed.can().redo()}>↷</Btn>
      <span className="tb-sep" />
      <select className="tb-select" value={block} aria-label="문단 종류"
        onChange={(e) => {
          const v = e.target.value
          const c = ed.chain().focus()
          ;(v === 'p' ? c.setParagraph() : c.setHeading({ level: Number(v[1]) })).run()
        }}>
        {BLOCK_TYPES.map((b) => <option key={b.value} value={b.value}>{b.label}</option>)}
      </select>
      <select className="tb-select narrow" value={FONT_SIZES.includes(cur) ? cur : ''} aria-label="글자 크기" onChange={(e) => e.target.value && size(Number(e.target.value))}>
        {!FONT_SIZES.includes(cur) && <option value="">{cur}pt</option>}
        {FONT_SIZES.map((s) => <option key={s} value={s}>{s}pt</option>)}
      </select>
      <span className="tb-seg">
        <Btn label="글자 작게" onClick={() => step(-1)}>가<small>−</small></Btn>
        <Btn label="글자 크게" onClick={() => step(1)}>가<small>+</small></Btn>
      </span>
      <span className="tb-sep" />
      <Btn label="굵게 (Ctrl+B)" active={ed.isActive('bold')} onClick={() => ed.chain().focus().toggleBold().run()}><b>B</b></Btn>
      <Btn label="기울임 (Ctrl+I)" active={ed.isActive('italic')} onClick={() => ed.chain().focus().toggleItalic().run()}><i>I</i></Btn>
      <Btn label="밑줄 (Ctrl+U)" active={ed.isActive('underline')} onClick={() => ed.chain().focus().toggleUnderline().run()}><u>U</u></Btn>
      <Btn label="취소선" active={ed.isActive('strike')} onClick={() => ed.chain().focus().toggleStrike().run()}><s>S</s></Btn>
      <Palette label="글자색" colors={COLORS} icon={<span className="tb-color" style={{ borderBottomColor: ts.color || 'currentColor' }}>A</span>}
        onPick={(c) => ed.chain().focus().setColor(rgb(c)).run()} onReset={() => ed.chain().focus().unsetColor().run()} />
      <Palette label="배경색" colors={BG_COLORS} icon={<span className="tb-bg" style={{ background: ts.backgroundColor || 'transparent' }}>A</span>}
        onPick={(c) => ed.chain().focus().setBackgroundColor(rgb(c)).run()} onReset={() => ed.chain().focus().unsetBackgroundColor().run()} />
      <span className="tb-sep" />
      <Btn label="왼쪽 정렬 (Ctrl+L)" active={ed.isActive({ textAlign: 'left' })} onClick={() => ed.chain().focus().setTextAlign('left').run()}>⇤</Btn>
      <Btn label="가운데 정렬 (Ctrl+E)" active={ed.isActive({ textAlign: 'center' })} onClick={() => ed.chain().focus().setTextAlign('center').run()}>≡</Btn>
      <Btn label="오른쪽 정렬 (Ctrl+R)" active={ed.isActive({ textAlign: 'right' })} onClick={() => ed.chain().focus().setTextAlign('right').run()}>⇥</Btn>
      <select className="tb-select narrow" value={LINE_HEIGHTS.find((v) => parseFloat(v) === parseFloat(lh)) || '1.5'} aria-label="줄간격"
        onChange={(e) => ed.chain().focus().setParagraphLineHeight(e.target.value === '1.5' ? null : e.target.value).run()}>
        {LINE_HEIGHTS.map((v) => <option key={v} value={v}>줄 {v}</option>)}
      </select>
      <span className="tb-sep" />
      <Btn label="인용" active={ed.isActive('blockquote')} onClick={() => ed.chain().focus().toggleBlockquote().run()}>❝</Btn>
      <select className="tb-select narrow" value="" aria-label="구분선 넣기 (Ctrl+Enter)"
        onChange={(e) => { if (e.target.value) insertDividerAndParagraph(ed, e.target.value); ed.commands.focus() }}>
        <option value="">구분선</option>
        {DIVIDERS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
      <Btn label="링크 (Ctrl+K)" active={ed.isActive('link')} onClick={onLink}>🔗</Btn>
      <Btn label="사진" onClick={() => fileRef.current?.click()}>🖼</Btn>
      <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => { onImage([...e.target.files]); e.target.value = '' }} />
      <Btn label="표" onClick={() => ed.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}>▦</Btn>
      <Btn label="코드" active={ed.isActive('codeBlock')} onClick={() => ed.chain().focus().toggleCodeBlock().run()}>{'</>'}</Btn>
      <Btn label="수식 (Alt+3)" onClick={() => insertMath(ed, false)}>∑</Btn>
    </div>
  )
}
