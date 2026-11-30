// 사진 노드 (인라인 <img data-type="figure" style="width:49%">)
// - 모서리 핸들로 크기 조절(% 표시)
// - 사진 옆 Backspace/Delete: 먼저 선택, 한 번 더 누르면 삭제. Esc는 선택 해제
import Image from '@tiptap/extension-image'
import { NodeSelection, TextSelection } from '@tiptap/pm/state'

class FigureView {
  constructor(node, view, getPos) {
    this.node = node
    this.view = view
    this.getPos = getPos
    this.dom = document.createElement('span')
    this.dom.className = 'fig'
    this.img = document.createElement('img')
    this.img.draggable = false
    this.dom.appendChild(this.img)
    this.label = document.createElement('span')
    this.label.className = 'fig-label'
    this.dom.appendChild(this.label)
    ;['nw', 'ne', 'sw', 'se'].forEach((d) => {
      const h = document.createElement('span')
      h.className = `fig-handle ${d}`
      h.dataset.dir = d
      h.addEventListener('pointerdown', (e) => this.startResize(e, d))
      this.dom.appendChild(h)
    })
    this.render()
  }

  render() {
    const a = this.node.attrs
    this.img.src = a.src
    if (a.alt) this.img.alt = a.alt
    this.dom.style.width = a.width || ''
    this.img.dataset.type = 'figure'
  }

  startResize(e, dir) {
    e.preventDefault()
    e.stopPropagation()
    const content = this.view.dom.getBoundingClientRect().width
    const start = this.dom.getBoundingClientRect().width
    const x0 = e.clientX
    const sign = dir.includes('w') ? -1 : 1
    let pct = (start / content) * 100
    this.dom.classList.add('resizing')
    const move = (ev) => {
      pct = Math.min(100, Math.max(5, ((start + sign * (ev.clientX - x0)) / content) * 100))
      pct = Math.round(pct * 10) / 10
      this.dom.style.width = `${pct}%`
      this.label.textContent = `${pct}%`
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      this.dom.classList.remove('resizing')
      const pos = this.getPos()
      const tr = this.view.state.tr.setNodeMarkup(pos, undefined, { ...this.node.attrs, width: `${pct}%` })
      tr.setSelection(NodeSelection.create(tr.doc, pos))
      this.view.dispatch(tr)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  update(node) {
    if (node.type !== this.node.type) return false
    this.node = node
    this.render()
    return true
  }
  selectNode() { this.dom.classList.add('selected') }
  deselectNode() { this.dom.classList.remove('selected') }
  stopEvent(e) { return !!e.target.closest?.('.fig-handle') }
  ignoreMutation() { return true }
}

export const Figure = Image.extend({
  inline: true,
  group: 'inline',
  draggable: false, // 끌어 옮기기는 imageDrag.js가 직접 처리해요
  addAttributes() {
    return {
      ...this.parent?.(),
      width: {
        default: null,
        parseHTML: (el) => el.style.width || null,
        renderHTML: (a) => (a.width ? { style: `width: ${a.width}` } : {}),
      },
      'data-type': { default: 'figure', parseHTML: () => 'figure', renderHTML: () => ({ 'data-type': 'figure' }) },
    }
  },
  addNodeView() {
    return ({ node, view, getPos }) => new FigureView(node, view, getPos)
  },
  addKeyboardShortcuts() {
    const ed = this.editor
    const selectAdjacent = (before) => () => {
      const { selection, doc } = ed.state
      if (selection instanceof NodeSelection) return false // 이미 선택돼 있으면 기본 동작(삭제)
      if (!selection.empty) return false
      const $p = selection.$from
      const n = before ? $p.nodeBefore : $p.nodeAfter
      if (!n || n.type.name !== 'image') return false
      const pos = before ? $p.pos - n.nodeSize : $p.pos
      ed.view.dispatch(ed.state.tr.setSelection(NodeSelection.create(doc, pos)))
      return true
    }
    return {
      Backspace: selectAdjacent(true),
      Delete: selectAdjacent(false),
      Escape: () => {
        const sel = ed.state.selection
        if (sel instanceof NodeSelection && sel.node.type.name === 'image') {
          ed.view.dispatch(ed.state.tr.setSelection(TextSelection.create(ed.state.doc, sel.to)))
          return true
        }
        return false
      },
    }
  },
}).configure({ inline: true, allowBase64: true })
