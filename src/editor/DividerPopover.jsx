// 구분선을 더블 클릭하면 뜨는 스타일 변경 팝오버
import { useEffect } from 'react'
import { DIVIDERS } from './extensions.js'

export default function DividerPopover({ editor, at, onClose }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    const onDown = (e) => { if (!e.target.closest?.('.divider-pop')) onClose() }
    document.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onDown)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('mousedown', onDown)
    }
  }, [onClose])
  const node = editor.state.doc.nodeAt(at.pos)
  if (!node || node.type.name !== 'horizontalRule') return null
  return (
    <div className="divider-pop tb-pop" style={{ left: at.x, top: at.y }} role="menu" aria-label="구분선 스타일">
      {DIVIDERS.map(([v, l]) => (
        <button key={v} type="button" className={`div-opt${node.attrs.variant === v ? ' on' : ''}`} aria-label={`구분선 ${l}`}
          onClick={() => {
            editor.chain().command(({ tr }) => { tr.setNodeMarkup(at.pos, undefined, { ...node.attrs, variant: v }); return true }).run()
            onClose()
          }}>
          <hr data-style={v} />
          <span>{l}</span>
        </button>
      ))}
    </div>
  )
}
