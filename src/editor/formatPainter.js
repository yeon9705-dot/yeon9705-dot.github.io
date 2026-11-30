// 모양 복사 (한글 방식, Alt+C)
// - 선택이 없으면: 커서 위치의 크기·굵게·기울임·밑줄·취소선·글자색·배경색을 복사
// - 선택이 있으면: 복사한 모양을 적용. 복사본에서 꺼진 속성은 해제까지 하고, Ctrl+Z 한 번에 되돌아가요(트랜잭션 1개).
import { Extension } from '@tiptap/core'

const FLAGS = ['bold', 'italic', 'underline', 'strike']

export function readFormat(state) {
  const { $from } = state.selection
  const marks = state.storedMarks || $from.marks()
  const has = (n) => marks.some((m) => m.type.name === n)
  const ts = marks.find((m) => m.type.name === 'textStyle')?.attrs || {}
  return {
    bold: has('bold'), italic: has('italic'), underline: has('underline'), strike: has('strike'),
    fontSize: ts.fontSize || null, color: ts.color || null, backgroundColor: ts.backgroundColor || null,
  }
}

export const FormatPainter = Extension.create({
  name: 'formatPainter',
  addStorage() {
    return { copied: null }
  },
  addCommands() {
    return {
      formatPainter: () => ({ state, tr, dispatch }) => {
        const st = this.storage
        if (state.selection.empty) {
          st.copied = readFormat(state)
          this.editor.emit('formatPainter', st.copied)
          return true
        }
        if (!st.copied) return false
        const f = st.copied
        const { from, to } = state.selection
        const S = state.schema.marks
        FLAGS.forEach((n) => {
          if (!S[n]) return
          if (f[n]) tr.addMark(from, to, S[n].create())
          else tr.removeMark(from, to, S[n])
        })
        // textStyle: 기존 textStyle을 지우고 복사한 값만 다시 넣어요(없는 값은 해제)
        tr.removeMark(from, to, S.textStyle)
        const attrs = { fontSize: f.fontSize, color: f.color, backgroundColor: f.backgroundColor }
        if (attrs.fontSize || attrs.color || attrs.backgroundColor) tr.addMark(from, to, S.textStyle.create(attrs))
        if (dispatch) dispatch(tr)
        return true
      },
    }
  },
  addKeyboardShortcuts() {
    return { 'Alt-c': () => this.editor.commands.formatPainter() }
  },
})
