// 수식 노드 (PowerPoint 방식)
// - 저장: <span data-type="math-inline" data-latex="…"></span> / <div data-type="math-block" data-latex="…"></div> (표준 LaTeX)
// - 표시: KaTeX. 편집: MathLive <math-field> (처음 열 때만 불러옴)
// - Alt+3 또는 본문 `$…$`(닫는 `$` 순간 변환, 붙여넣기도 변환)로 인라인 수식. 편집 중 Alt+3은 인라인↔블록 전환
// - 커서 2단계: 화살표로 다가가면 먼저 수식 바로 바깥, 한 번 더 누르면 안으로. 좌우 가장자리 클릭은 바깥 커서, 가운데 클릭은 편집
import { Node, InputRule, PasteRule } from '@tiptap/core'
import { TextSelection, NodeSelection } from '@tiptap/pm/state'
import katex from 'katex'
import { loadMathLive, configureField } from './mathLive.js'
import { normalizeLatex, dollarToMath } from './mathTools.js'
import { setActiveMath, getActiveMath } from './mathStore.js'

const EDGE = 5 // 가장자리 클릭 폭(px)

class MathView {
  constructor(node, view, getPos, editor) {
    this.node = node
    this.view = view
    this.getPos = getPos
    this.editor = editor
    this.block = node.type.name === 'mathBlock'
    this.dom = document.createElement(this.block ? 'div' : 'span')
    this.dom.className = this.block ? 'math-node block' : 'math-node'
    this.dom.dataset.type = this.block ? 'math-block' : 'math-inline'
    this.dom.__mathView = this
    this.out = document.createElement(this.block ? 'div' : 'span')
    this.out.className = 'math-render'
    this.dom.appendChild(this.out)
    this.dom.addEventListener('mousedown', (e) => this.onMouseDown(e))
    this.render()
  }

  render() {
    const tex = this.node.attrs.latex || ''
    if (!tex) {
      this.out.textContent = '수식'
      this.out.classList.add('empty-math')
      return
    }
    this.out.classList.remove('empty-math')
    try {
      katex.render(tex, this.out, { displayMode: this.block, throwOnError: false })
    } catch (e) {
      this.out.textContent = tex
    }
  }

  onMouseDown(e) {
    if (this.mf || e.button !== 0) return
    const r = this.dom.getBoundingClientRect()
    const pos = this.getPos()
    if (!this.block && (e.clientX - r.left < EDGE || r.right - e.clientX < EDGE)) {
      // 가장자리: 수식 바깥에 커서
      e.preventDefault()
      const at = e.clientX - r.left < EDGE ? pos : pos + this.node.nodeSize
      this.view.dispatch(this.view.state.tr.setSelection(TextSelection.create(this.view.state.doc, at)))
      this.view.focus()
      return
    }
    e.preventDefault()
    this.startEdit('end')
  }

  async startEdit(caret = 'end') {
    if (this.mf) return
    getActiveMath()?.done()
    const { MathfieldElement } = await loadMathLive()
    const mf = new MathfieldElement()
    this.mf = mf
    mf.className = 'math-field'
    mf.value = this.node.attrs.latex || ''
    this.out.style.display = 'none'
    this.dom.appendChild(mf)
    this.dom.classList.add('editing')
    this.ctl = configureField(mf, {
      onEnter: () => this.done(),
      onEscape: () => this.done('after'),
      onEmptyBackspace: () => this.remove(),
      onToggle: () => this.toggle(),
      onMoveOut: (dir) => this.done(dir === 'backward' || dir === 'upward' ? 'before' : 'after'),
    })
    // 바깥을 누르면 확정 (리본을 누를 때는 확정하지 않음)
    this.onFocusOut = (e) => {
      if (e.relatedTarget && (e.relatedTarget.closest?.('.math-ribbon') || this.dom.contains(e.relatedTarget))) return
      setTimeout(() => { if (this.mf && !this.mf.hasFocus() && !document.activeElement?.closest?.('.math-ribbon')) this.done() }, 0)
    }
    mf.addEventListener('focusout', this.onFocusOut)
    requestAnimationFrame(() => {
      mf.focus()
      if (caret === 'start') mf.position = 0
      else mf.executeCommand('moveToMathfieldEnd')
    })
    setActiveMath({
      mf,
      isBlock: this.block,
      insert: (latex) => this.ctl.insertStructure(latex),
      command: (c) => this.ctl.command(c),
      getLatex: () => normalizeLatex(mf.getValue('latex')),
      setLatex: (s) => { mf.value = s },
      done: () => this.done(),
      toggle: () => this.toggle(),
    })
  }

  // 편집 마치기. exit: undefined(제자리) | 'after' | 'before'
  done(exit) {
    const mf = this.mf
    if (!mf) return
    this.ctl?.assemble()
    const latex = normalizeLatex(mf.getValue('latex'))
    mf.removeEventListener('focusout', this.onFocusOut)
    this.mf = null
    mf.remove()
    this.out.style.display = ''
    this.dom.classList.remove('editing')
    if (getActiveMath()?.mf === mf) setActiveMath(null)
    const pos = this.getPos()
    if (pos === undefined) return
    const { state } = this.view
    let tr = state.tr
    if (!latex) {
      tr = tr.delete(pos, pos + this.node.nodeSize)
      tr.setSelection(TextSelection.near(tr.doc.resolve(pos)))
    } else {
      if (latex !== this.node.attrs.latex) tr = tr.setNodeMarkup(pos, undefined, { latex })
      const at = exit === 'before' ? pos : pos + this.node.nodeSize
      if (exit) tr.setSelection(TextSelection.near(tr.doc.resolve(at), exit === 'before' ? -1 : 1))
      else if (this.block) tr.setSelection(NodeSelection.create(tr.doc, pos))
      else tr.setSelection(TextSelection.create(tr.doc, pos + this.node.nodeSize))
    }
    this.view.dispatch(tr)
    this.view.focus()
  }

  remove() {
    const mf = this.mf
    if (mf) { mf.removeEventListener('focusout', this.onFocusOut); mf.remove(); this.mf = null }
    if (getActiveMath()?.mf === mf) setActiveMath(null)
    const pos = this.getPos()
    const tr = this.view.state.tr.delete(pos, pos + this.node.nodeSize)
    tr.setSelection(TextSelection.near(tr.doc.resolve(Math.min(pos, tr.doc.content.size))))
    this.view.dispatch(tr)
    this.view.focus()
  }

  // 인라인 ↔ 블록 전환 (편집을 이어서)
  toggle() {
    const mf = this.mf
    if (!mf) return
    this.ctl?.assemble()
    const latex = normalizeLatex(mf.getValue('latex'))
    mf.removeEventListener('focusout', this.onFocusOut)
    this.mf = null
    mf.remove()
    if (getActiveMath()?.mf === mf) setActiveMath(null)
    const pos = this.getPos()
    const schema = this.view.state.schema
    const { state } = this.view
    let tr = state.tr
    let newPos
    if (this.block) {
      // 블록 → 인라인: 문단으로 감싸서
      const para = schema.nodes.paragraph.create(null, schema.nodes.mathInline.create({ latex }))
      tr = tr.replaceWith(pos, pos + this.node.nodeSize, para)
      newPos = pos + 1
    } else {
      // 인라인 → 블록: 문단을 나눠 그 사이에
      tr = tr.delete(pos, pos + this.node.nodeSize)
      const $p = tr.doc.resolve(pos)
      const blockNode = schema.nodes.mathBlock.create({ latex })
      if ($p.parent.content.size === 0) {
        tr = tr.replaceWith($p.before(), $p.after(), blockNode)
        newPos = $p.before()
      } else if (pos === $p.start()) {
        // 문단 맨 앞이면 문단 앞에
        tr = tr.insert($p.before(), blockNode)
        newPos = $p.before()
      } else if (pos === $p.end()) {
        // 문단 맨 끝이면 문단 뒤에
        tr = tr.insert($p.after(), blockNode)
        newPos = $p.after()
      } else {
        // 가운데면 문단을 나눠 그 사이(pos+1 = 앞 문단이 닫힌 바로 뒤)에
        tr = tr.split(pos)
        tr = tr.insert(pos + 1, blockNode)
        newPos = pos + 1
      }
    }
    this.view.dispatch(tr)
    const dom = this.view.nodeDOM(newPos)
    dom?.__mathView?.startEdit('end')
  }

  update(node) {
    if (node.type !== this.node.type) return false
    this.node = node
    if (!this.mf) this.render()
    return true
  }
  selectNode() { this.dom.classList.add('selected') }
  deselectNode() { this.dom.classList.remove('selected') }
  stopEvent(e) { return !!this.mf && this.dom.contains(e.target) }
  ignoreMutation() { return true }
  destroy() { if (this.mf && getActiveMath()?.mf === this.mf) setActiveMath(null) }
}

function openAt(editor, pos, caret) {
  const dom = editor.view.nodeDOM(pos)
  dom?.__mathView?.startEdit(caret)
}

export function insertMath(editor, block = false) {
  const { from } = editor.state.selection
  const type = block ? 'mathBlock' : 'mathInline'
  editor.chain().focus().insertContent({ type, attrs: { latex: '' } }).run()
  // 방금 넣은 노드 찾기
  let pos = -1
  editor.state.doc.nodesBetween(Math.max(0, from - 2), Math.min(editor.state.doc.content.size, from + 3), (n, p) => {
    if (n.type.name === type && !n.attrs.latex) pos = p
  })
  if (pos >= 0) requestAnimationFrame(() => openAt(editor, pos, 'end'))
}

const latexAttr = {
  latex: {
    default: '',
    parseHTML: (el) => el.getAttribute('data-latex') || '',
    renderHTML: (a) => ({ 'data-latex': a.latex || '' }),
  },
}

export const MathInline = Node.create({
  name: 'mathInline',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  addAttributes: () => latexAttr,
  parseHTML: () => [{ tag: 'span[data-type="math-inline"]' }],
  renderHTML: ({ HTMLAttributes }) => ['span', { 'data-type': 'math-inline', ...HTMLAttributes }],
  addNodeView() {
    return ({ node, view, getPos }) => new MathView(node, view, getPos, this.editor)
  },
  addInputRules() {
    return [new InputRule({
      // 닫는 $ 를 치는 순간: …$수식$
      find: /(^|[^$\\])\$([^$\n]+)\$$/,
      handler: ({ state, range, match }) => {
        const inner = match[2]
        if (!dollarToMath(inner, match[1])) return null
        const start = range.from + match[1].length
        state.tr.replaceWith(start, range.to, this.type.create({ latex: inner }))
      },
    })]
  },
  addPasteRules() {
    return [new PasteRule({
      find: (text) => {
        const out = []
        const re = /(^|[^$\\])\$([^$\n]+)\$/g
        let m
        while ((m = re.exec(text))) {
          if (dollarToMath(m[2], m[1])) out.push({ index: m.index + m[1].length, text: `$${m[2]}$`, data: { latex: m[2] } })
        }
        return out
      },
      handler: ({ state, range, match }) => {
        state.tr.replaceWith(range.from, range.to, this.type.create({ latex: match.data.latex }))
      },
    })]
  },
  addKeyboardShortcuts() {
    const ed = this.editor
    const near = (dir) => () => {
      const sel = ed.state.selection
      if (sel instanceof NodeSelection && /^math/.test(sel.node.type.name)) {
        openAt(ed, sel.from, dir > 0 ? 'start' : 'end')
        return true
      }
      if (!sel.empty) return false
      const n = dir > 0 ? sel.$from.nodeAfter : sel.$from.nodeBefore
      if (!n || n.type.name !== 'mathInline') return false
      // 이미 바로 바깥에 있음 → 한 번 더 누르면 안으로
      openAt(ed, dir > 0 ? sel.from : sel.from - n.nodeSize, dir > 0 ? 'start' : 'end')
      return true
    }
    return {
      'Alt-3': () => { insertMath(ed, false); return true },
      ArrowRight: near(1),
      ArrowLeft: near(-1),
    }
  },
})

export const MathBlock = Node.create({
  name: 'mathBlock',
  group: 'block',
  atom: true,
  selectable: true,
  addAttributes: () => latexAttr,
  parseHTML: () => [{ tag: 'div[data-type="math-block"]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', { 'data-type': 'math-block', ...HTMLAttributes }],
  addNodeView() {
    return ({ node, view, getPos }) => new MathView(node, view, getPos, this.editor)
  },
  addKeyboardShortcuts() {
    const ed = this.editor
    return {
      Enter: () => {
        const sel = ed.state.selection
        if (sel instanceof NodeSelection && sel.node.type.name === 'mathBlock') { openAt(ed, sel.from, 'end'); return true }
        return false
      },
    }
  },
})
