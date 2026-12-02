// 서식 복사 (한글 모양 복사 방식, Alt+C 하나로 복사·적용)
// - 커서만 있을 때: 그 줄의 서식을 복사
// - 드래그로 선택했을 때: 복사해 둔 서식을 적용 (복사해 둔 것이 없으면 선택 시작 줄의 서식을 복사)
// - 복사 대상: 문단 유형(본문/소제목 1~3) + 정렬 + 글자 서식(크기·굵게·기울임·밑줄·취소선·글자색·배경색). 줄간격·링크는 그대로
// - 적용: 유형이 바뀌는 줄은 줄 전체, 유형이 같은 줄은 선택한 글자만. 빈 줄·사진만 있는 줄은 건너뜀
// - 모든 변경을 트랜잭션 1개로, closeHistory로 앞 입력과 분리 → Ctrl+Z 한 번에 복구
import { Extension } from '@tiptap/core'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { closeHistory } from '@tiptap/pm/history'
import { BLOCK_TYPES, blockTypeOf } from './blockTypes.js'

const FLAGS = [['bold', '굵게'], ['italic', '기울임'], ['underline', '밑줄'], ['strike', '취소선']]
const ALIGN_NAME = { center: '가운데 정렬', right: '오른쪽 정렬' }

function marksAt(doc, pos) {
  const n = doc.nodeAt(pos)
  if (n && n.isText) return n.marks
  return doc.resolve(pos).marks()
}

function formatOf(block, marks) {
  const has = (n) => marks.some((m) => m.type.name === n)
  const ts = marks.find((m) => m.type.name === 'textStyle')?.attrs || {}
  return {
    type: blockTypeOf(block),
    align: block.attrs.textAlign || null,
    bold: has('bold'), italic: has('italic'), underline: has('underline'), strike: has('strike'),
    fontSize: ts.fontSize || null, color: ts.color || null, backgroundColor: ts.backgroundColor || null,
  }
}

// 커서 줄 (선택이 있으면 선택 시작 줄)의 서식
export function readFormat(state) {
  const { $from, empty, from } = state.selection
  const marks = empty ? (state.storedMarks || $from.marks()) : marksAt(state.doc, from)
  return formatOf($from.parent, marks)
}

// 안내 문구용: 「소제목 2 · 15pt · 굵게」
export function describeFormat(f) {
  const bt = BLOCK_TYPES.find((b) => b.value === f.type) || BLOCK_TYPES[0]
  const parts = [bt.label, f.fontSize ? `${parseFloat(f.fontSize)}pt` : `${bt.pt}pt`]
  if (ALIGN_NAME[f.align]) parts.push(ALIGN_NAME[f.align])
  FLAGS.forEach(([n, l]) => { if (f[n]) parts.push(l) })
  if (f.color) parts.push('글자색')
  if (f.backgroundColor) parts.push('배경색')
  return parts.join(' · ')
}

// 글자 서식을 [a, b) 범위에 적용 (꺼진 속성은 해제)
function paintMarks(tr, S, a, b, f, onlySizeBold = false) {
  if (a >= b) return
  if (onlySizeBold) {
    if (f.bold) tr.addMark(a, b, S.bold.create()); else tr.removeMark(a, b, S.bold)
    // 크기만 바꾸고 색은 남겨요
    tr.doc.nodesBetween(a, b, (node, pos) => {
      if (!node.isText) return
      const s = Math.max(a, pos), e = Math.min(b, pos + node.nodeSize)
      const old = node.marks.find((m) => m.type === S.textStyle)?.attrs || {}
      const attrs = { ...old, fontSize: f.fontSize }
      tr.removeMark(s, e, S.textStyle)
      if (attrs.fontSize || attrs.color || attrs.backgroundColor) tr.addMark(s, e, S.textStyle.create(attrs))
    })
    return
  }
  FLAGS.forEach(([n]) => {
    if (!S[n]) return
    if (f[n]) tr.addMark(a, b, S[n].create())
    else tr.removeMark(a, b, S[n])
  })
  tr.removeMark(a, b, S.textStyle)
  const attrs = { fontSize: f.fontSize, color: f.color, backgroundColor: f.backgroundColor }
  if (attrs.fontSize || attrs.color || attrs.backgroundColor) tr.addMark(a, b, S.textStyle.create(attrs))
}

// 복사한 서식을 선택 범위에 적용. 적용한 줄 수를 돌려줘요.
export function applyFormat(state, f) {
  const { from, to } = state.selection
  const S = state.schema.marks
  const N = state.schema.nodes
  const tr = state.tr
  const target = BLOCK_TYPES.find((b) => b.value === f.type) || BLOCK_TYPES[0]
  const lines = []
  state.doc.nodesBetween(from, to, (node, pos) => {
    if (!node.isTextblock) return true
    if (node.type.name === 'codeBlock') return false
    if (!node.textContent.trim()) return false // 빈 줄, 사진·수식만 있는 줄
    lines.push({ node, pos })
    return false
  })
  lines.forEach(({ node, pos }) => {
    const start = pos + 1, end = pos + 1 + node.content.size
    const $p = tr.doc.resolve(pos)
    const cur = blockTypeOf(node)
    if (cur !== f.type) {
      const type = target.level ? N.heading : N.paragraph
      const attrs = { ...node.attrs, textAlign: f.align }
      if (target.level) attrs.level = target.level
      else delete attrs.level
      if ($p.parent.canReplaceWith($p.index(), $p.index() + 1, type)) {
        tr.setNodeMarkup(pos, type, type === N.heading ? attrs : { textAlign: attrs.textAlign, lineHeight: attrs.lineHeight ?? null })
        paintMarks(tr, S, start, end, f)
      } else {
        // 소제목으로 바꿀 수 없는 줄(예전 목록 항목의 첫 줄): 글자 크기·굵기만 같게
        const size = f.fontSize || (target.level ? `${target.pt}pt` : null)
        paintMarks(tr, S, start, end, { ...f, fontSize: size, bold: f.bold || !!target.level }, true)
      }
      return
    }
    const a = Math.max(from, start), b = Math.min(to, end)
    paintMarks(tr, S, a, b, f)
    // 줄 글자 전체를 선택했으면 정렬도 같게
    const whole = state.doc.textBetween(start, end).trim() === state.doc.textBetween(a, b).trim()
    if (whole && (node.attrs.textAlign || null) !== f.align) tr.setNodeMarkup(pos, undefined, { ...node.attrs, textAlign: f.align })
  })
  return { tr: closeHistory(tr), count: lines.length }
}

export const FormatPainter = Extension.create({
  name: 'formatPainter',
  addStorage() {
    return { copied: null }
  },
  addCommands() {
    return {
      formatPainter: () => ({ state, dispatch }) => {
        const st = this.storage
        if (state.selection.empty || !st.copied) {
          st.copied = readFormat(state)
          this.editor.emit('formatPainter', { kind: 'copy', text: `서식 복사됨: ${describeFormat(st.copied)}` })
          return true
        }
        const { tr, count } = applyFormat(state, st.copied)
        if (!count) {
          this.editor.emit('formatPainter', { kind: 'none', text: '글자가 있는 줄에만 적용할 수 있어요' })
          return true
        }
        if (dispatch) dispatch(tr)
        this.editor.emit('formatPainter', { kind: 'apply', text: `서식 적용됨: ${describeFormat(st.copied)}` })
        return true
      },
    }
  },
  addProseMirrorPlugins() {
    const ed = this.editor
    return [new Plugin({
      key: new PluginKey('formatPainterKey'),
      props: {
        // macOS ⌥C는 e.key가 'ç'라서 e.code로 판별해요
        handleKeyDown: (view, e) => {
          if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.code === 'KeyC') {
            e.preventDefault()
            ed.commands.formatPainter()
            return true
          }
          return false
        },
      },
    })]
  },
})
