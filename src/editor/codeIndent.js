// 코드 블록 들여쓰기
// - Tab / Shift+Tab: 4칸 (여러 줄 선택 포함)
// - Enter: 줄의 들여쓰기를 이어받고, `:`로 끝나면 4칸 더
// - 들여쓰기 안에서 Backspace: 4칸 단위로 지움
import { Extension } from '@tiptap/core'
import { TextSelection } from '@tiptap/pm/state'

const IND = '    '

function codeCtx(state) {
  const { $from, $to } = state.selection
  if ($from.parent.type.name !== 'codeBlock' || !$from.sameParent($to)) return null
  const start = $from.start()
  const text = $from.parent.textContent
  return { start, text, from: state.selection.from - start, to: state.selection.to - start }
}
const lineStart = (text, i) => text.lastIndexOf('\n', i - 1) + 1

export const CodeIndent = Extension.create({
  name: 'codeIndent',
  addKeyboardShortcuts() {
    const ed = this.editor
    return {
      Tab: () => {
        const c = codeCtx(ed.state)
        if (!c) return false
        const { tr } = ed.state
        if (c.from === c.to) {
          ed.view.dispatch(tr.insertText(IND))
          return true
        }
        // 선택한 줄들 앞에 4칸 (뒤에서부터 넣어 위치가 밀리지 않게)
        const starts = []
        for (let i = lineStart(c.text, c.from); i <= c.to; i = c.text.indexOf('\n', i) + 1) {
          starts.push(i)
          if (c.text.indexOf('\n', i) < 0) break
        }
        starts.reverse().forEach((s) => tr.insertText(IND, c.start + s))
        const n = starts.length * IND.length
        tr.setSelection(TextSelection.create(tr.doc, c.start + c.from + IND.length, c.start + c.to + n))
        ed.view.dispatch(tr)
        return true
      },
      'Shift-Tab': () => {
        const c = codeCtx(ed.state)
        if (!c) return false
        const { tr } = ed.state
        const starts = []
        for (let i = lineStart(c.text, c.from); i <= Math.max(c.to, c.from); i = c.text.indexOf('\n', i) + 1) {
          starts.push(i)
          if (c.text.indexOf('\n', i) < 0) break
        }
        let removedBeforeFrom = 0
        let removedTotal = 0
        starts.reverse().forEach((s) => {
          const m = c.text.slice(s).match(/^ {1,4}/)
          if (m) {
            tr.delete(c.start + s, c.start + s + m[0].length)
            removedTotal += m[0].length
            if (s === lineStart(c.text, c.from)) removedBeforeFrom = Math.min(m[0].length, c.from - s)
          }
        })
        const from = c.start + c.from - removedBeforeFrom
        const to = c.from === c.to ? from : c.start + c.to - removedTotal
        tr.setSelection(TextSelection.create(tr.doc, from, Math.max(from, to)))
        ed.view.dispatch(tr)
        return true
      },
      Enter: () => {
        const c = codeCtx(ed.state)
        if (!c || c.from !== c.to) return false
        const ls = lineStart(c.text, c.from)
        const line = c.text.slice(ls, c.from)
        let indent = line.match(/^ */)[0]
        if (/:\s*$/.test(line)) indent += IND
        ed.view.dispatch(ed.state.tr.insertText(`\n${indent}`).scrollIntoView())
        return true
      },
      Backspace: () => {
        const c = codeCtx(ed.state)
        if (!c || c.from !== c.to) return false
        const ls = lineStart(c.text, c.from)
        const before = c.text.slice(ls, c.from)
        if (!before.length || /[^ ]/.test(before)) return false
        const k = before.length % 4 || 4
        ed.view.dispatch(ed.state.tr.delete(c.start + c.from - k, c.start + c.from))
        return true
      },
    }
  },
})
