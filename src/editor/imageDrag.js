// 사진 여러 장 다루기
// - 드래그 범위 선택: 드래그 사각형과 겹치는 사진을 모두 파랗게 선택해요.
//   브라우저 기본 선택에 맡기지 않고 좌표로 직접 계산하고, 종이 바깥 여백에서 시작해도 동작해요.
// - 선택한 사진을 끌어 이동: 「사진 N장 이동」 미리보기 + 넣을 자리 선, Esc 취소, Ctrl+Z 한 번에 복구(트랜잭션 1개).
import { Plugin, PluginKey, NodeSelection } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import { getActiveMath } from './math/mathStore.js'

export const multiKey = new PluginKey('imageMulti')

// 플러그인 상태 = 선택된 사진 위치들(문서가 바뀌면 위치를 따라감)
export const imageMultiPlugin = new Plugin({
  key: multiKey,
  state: {
    init: () => [],
    apply(tr, prev) {
      const meta = tr.getMeta(multiKey)
      if (meta) return meta
      if (!tr.docChanged || !prev.length) return prev
      return prev.map((p) => tr.mapping.map(p)).filter((p) => tr.doc.nodeAt(p)?.type.name === 'image')
    },
  },
  props: {
    decorations(state) {
      const ps = multiKey.getState(state)
      if (!ps.length) return null
      return DecorationSet.create(state.doc, ps.map((p) => Decoration.node(p, p + 1, { class: 'multi-selected' })))
    },
  },
})

export const selectedImages = (state) => multiKey.getState(state) || []
const setSelected = (view, ps) => view.dispatch(view.state.tr.setMeta(multiKey, ps))

function imagePositions(view) {
  const out = []
  view.state.doc.descendants((n, p) => { if (n.type.name === 'image') out.push(p) })
  return out
}
const overlap = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top

// outer: 종이 바깥 여백까지 포함한 영역, layer: 사각형·미리보기를 그릴 요소(position: relative)
export function attachImageDrag(editor, outer, layer) {
  const view = editor.view
  let mode = null // 'rect' | 'move'
  let start = null
  let box = null
  let ghost = null
  let caret = null
  let target = null

  const local = (x, y) => {
    const r = layer.getBoundingClientRect()
    return { x: x - r.left, y: y - r.top }
  }
  function cleanup() {
    box?.remove(); ghost?.remove(); caret?.remove()
    box = ghost = caret = null
    mode = null
    target = null
    document.body.classList.remove('img-dragging')
  }

  function onDown(e) {
    if (e.button !== 0 || !editor.isEditable) return
    if (e.target.closest?.('.fig-handle, .table-toolbar, .divider-pop, .tb-pop')) return
    // 수식을 편집하는 중에 바깥을 누르면 먼저 확정 (아래에서 기본 동작을 막으면 포커스가 안 빠지므로)
    if (getActiveMath() && !e.target.closest?.('.math-node.editing')) getActiveMath().done()
    if (e.target.closest?.('.math-node')) return
    const fig = e.target.closest?.('.fig')
    if (fig && view.dom.contains(fig)) {
      const pos = view.posAtDOM(fig, 0)
      const sel = selectedImages(view.state)
      const moving = sel.includes(pos) ? sel : [pos]
      start = { x: e.clientX, y: e.clientY, moving }
      mode = 'pending-move'
      e.preventDefault()
      if (!sel.includes(pos)) {
        setSelected(view, [])
        view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, pos)))
      }
      view.focus()
      return
    }
    const inText = view.dom.contains(e.target) && e.target !== view.dom
    start = { x: e.clientX, y: e.clientY, inText }
    mode = 'pending-rect'
    if (!inText) e.preventDefault() // 여백에서 시작하면 브라우저 글자 선택을 막아요
  }

  function onMove(e) {
    if (!mode || !start) return
    const dx = e.clientX - start.x
    const dy = e.clientY - start.y
    if (mode === 'pending-rect' && Math.hypot(dx, dy) > 5) {
      mode = 'rect'
      box = document.createElement('div')
      box.className = 'drag-box'
      layer.appendChild(box)
    }
    if (mode === 'pending-move' && Math.hypot(dx, dy) > 5) {
      mode = 'move'
      document.body.classList.add('img-dragging')
      ghost = document.createElement('div')
      ghost.className = 'drag-ghost'
      ghost.textContent = `사진 ${start.moving.length}장 이동`
      layer.appendChild(ghost)
      caret = document.createElement('div')
      caret.className = 'drop-caret'
      layer.appendChild(caret)
    }
    if (mode === 'rect') {
      const r = { left: Math.min(start.x, e.clientX), right: Math.max(start.x, e.clientX), top: Math.min(start.y, e.clientY), bottom: Math.max(start.y, e.clientY) }
      const a = local(r.left, r.top)
      Object.assign(box.style, { left: `${a.x}px`, top: `${a.y}px`, width: `${r.right - r.left}px`, height: `${r.bottom - r.top}px` })
      const hits = imagePositions(view).filter((p) => {
        const dom = view.nodeDOM(p)
        return dom && overlap(dom.getBoundingClientRect(), r)
      })
      const cur = selectedImages(view.state)
      if (hits.join() !== cur.join()) setSelected(view, hits)
    }
    if (mode === 'move') {
      const g = local(e.clientX, e.clientY)
      Object.assign(ghost.style, { left: `${g.x + 14}px`, top: `${g.y + 14}px` })
      const hit = view.posAtCoords({ left: e.clientX, top: e.clientY })
      if (hit) {
        target = hit.pos
        const c = view.coordsAtPos(target)
        const a = local(c.left, c.top)
        Object.assign(caret.style, { left: `${a.x}px`, top: `${a.y}px`, height: `${Math.max(16, c.bottom - c.top)}px` })
      }
    }
  }

  function onUp() {
    if (mode === 'pending-rect' && start && !start.inText) setSelected(view, [])
    if (mode === 'pending-rect' && start?.inText && selectedImages(view.state).length) setSelected(view, [])
    if (mode === 'move' && target != null) moveImages(view, start.moving, target)
    if (mode === 'rect' && selectedImages(view.state).length === 1) {
      // 한 장만 걸리면 일반 사진 선택으로
      const p = selectedImages(view.state)[0]
      view.dispatch(view.state.tr.setMeta(multiKey, []).setSelection(NodeSelection.create(view.state.doc, p)))
    }
    start = null
    cleanup()
  }

  function onKey(e) {
    if (e.key !== 'Escape') return
    if (mode === 'move' || mode === 'rect') {
      start = null
      cleanup()
      e.preventDefault()
    } else if (selectedImages(view.state).length) {
      setSelected(view, [])
    }
  }

  outer.addEventListener('mousedown', onDown)
  window.addEventListener('mousemove', onMove)
  window.addEventListener('mouseup', onUp)
  window.addEventListener('keydown', onKey, true)
  return () => {
    outer.removeEventListener('mousedown', onDown)
    window.removeEventListener('mousemove', onMove)
    window.removeEventListener('mouseup', onUp)
    window.removeEventListener('keydown', onKey, true)
    cleanup()
  }
}

// 사진들을 target 위치로 옮겨요 (트랜잭션 1개 → Ctrl+Z 한 번에 복구)
export function moveImages(view, positions, target) {
  const { state } = view
  const ps = [...positions].sort((a, b) => a - b)
  if (ps.some((p) => target > p && target <= p + 1)) return // 제자리
  const nodes = ps.map((p) => state.doc.nodeAt(p)).filter(Boolean)
  const tr = state.tr
  ;[...ps].reverse().forEach((p) => tr.delete(p, p + 1))
  const at = tr.mapping.map(target)
  const $at = tr.doc.resolve(at)
  if (!$at.parent.inlineContent) return
  tr.insert(at, nodes)
  tr.setMeta(multiKey, nodes.map((_, i) => at + i))
  view.dispatch(tr.scrollIntoView())
}
