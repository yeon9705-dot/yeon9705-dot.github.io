// 표 안에 커서가 있으면 표 위에 뜨는 미니 툴바: 행/열 추가·삭제, 셀 배경색
import { rgb } from './extensions.js'

const CELL_BG = ['#ffffff', '#f2f4f6', '#e8f3ff', '#dff5ea', '#fff4d6', '#ffe0e3']

export default function TableToolbar({ editor, pos }) {
  if (!editor || !pos) return null
  const run = (f) => () => f(editor.chain().focus()).run()
  const B = ({ label, onClick, children }) => (
    <button type="button" className="tb-btn small" onMouseDown={(e) => e.preventDefault()} onClick={onClick} aria-label={label} title={label}>{children}</button>
  )
  return (
    <div className="table-toolbar" style={{ left: pos.x, top: pos.y }} role="toolbar" aria-label="표 도구">
      <B label="위에 행 추가" onClick={run((c) => c.addRowBefore())}>행↑</B>
      <B label="아래에 행 추가" onClick={run((c) => c.addRowAfter())}>행↓</B>
      <B label="행 삭제" onClick={run((c) => c.deleteRow())}>행✕</B>
      <span className="tb-sep" />
      <B label="왼쪽에 열 추가" onClick={run((c) => c.addColumnBefore())}>열←</B>
      <B label="오른쪽에 열 추가" onClick={run((c) => c.addColumnAfter())}>열→</B>
      <B label="열 삭제" onClick={run((c) => c.deleteColumn())}>열✕</B>
      <span className="tb-sep" />
      {CELL_BG.map((c) => (
        <button key={c} type="button" className="swatch small" style={{ background: c }} aria-label={`셀 배경색 ${c}`}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => editor.chain().focus().setCellAttribute('backgroundColor', c === '#ffffff' ? null : rgb(c)).run()} />
      ))}
      <span className="tb-sep" />
      <B label="표 삭제" onClick={run((c) => c.deleteTable())}>표✕</B>
    </div>
  )
}
