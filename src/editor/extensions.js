// 글쓰기 에디터 확장 모음 (TipTap 3)
import { Extension } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import { BulletList, OrderedList, ListItem } from '@tiptap/extension-list'
import HorizontalRule from '@tiptap/extension-horizontal-rule'
import { TextStyle, Color, BackgroundColor, FontSize } from '@tiptap/extension-text-style'
import TextAlign from '@tiptap/extension-text-align'
import { Table, TableRow, TableCell, TableHeader } from '@tiptap/extension-table'
import Image from '@tiptap/extension-image'
import { Plugin, PluginKey, TextSelection, NodeSelection } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import { CodeIndent } from './codeIndent.js'
import { FormatPainter } from './formatPainter.js'

export const FONT_SIZES = [10, 11, 12, 13, 14, 15, 16, 18, 20, 22, 24, 28, 32, 36]

// 브라우저는 style의 색을 rgb(…)로 읽어요. 처음부터 rgb로 넣어야 저장 → 다시 열기가 같아요.
export function rgb(hex) {
  const m = String(hex).match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i)
  return m ? `rgb(${parseInt(m[1], 16)}, ${parseInt(m[2], 16)}, ${parseInt(m[3], 16)})` : hex
}
export const LINE_HEIGHTS = ['1.2', '1.4', '1.5', '1.8', '2.0']
export const DIVIDERS = [
  ['solid', '실선'],
  ['thick', '굵은 선'],
  ['dotted', '점선'],
  ['dashed', '파선'],
  ['double', '이중선'],
  ['short', '짧은 중앙선'],
  ['dots', '3점'],
]

// 목록: 예전 글의 목록은 읽기만. `1. `, `- ` 입력으로 목록이 생기지 않게 입력 규칙을 꺼요.
const NoRuleBullet = BulletList.extend({ addInputRules: () => [], addKeyboardShortcuts: () => ({}) })
const NoRuleOrdered = OrderedList.extend({ addInputRules: () => [], addKeyboardShortcuts: () => ({}) })

// 문단 단위 줄간격 (문단·소제목의 style="line-height: …")
const ParagraphLineHeight = Extension.create({
  name: 'paragraphLineHeight',
  addGlobalAttributes() {
    return [{
      types: ['paragraph', 'heading'],
      attributes: {
        lineHeight: {
          default: null,
          // el.style.lineHeight는 2.0을 2로 바꾸므로 style 원문에서 그대로 읽어요(저장 → 다시 열기 동일)
          parseHTML: (el) => (el.getAttribute('style') || '').match(/line-height:\s*([^;]+)/)?.[1]?.trim() || null,
          renderHTML: (a) => (a.lineHeight ? { style: `line-height: ${a.lineHeight}` } : {}),
        },
      },
    }]
  },
  addCommands() {
    return {
      setParagraphLineHeight: (v) => ({ commands }) =>
        ['paragraph', 'heading'].map((t) => commands.updateAttributes(t, { lineHeight: v })).some(Boolean),
    }
  },
})

// 구분선 7종 (data-style)
export const Divider = HorizontalRule.extend({
  addAttributes() {
    return {
      variant: {
        default: 'solid',
        parseHTML: (el) => el.getAttribute('data-style') || 'solid',
        renderHTML: (a) => ({ 'data-style': a.variant || 'solid' }),
      },
    }
  },
  addInputRules: () => [], // --- 입력으로 자동 생성하지 않음 (Ctrl+Enter·툴바로만)
})

// 표 셀 배경색
const cellBg = {
  backgroundColor: {
    default: null,
    parseHTML: (el) => el.style.backgroundColor || null,
    renderHTML: (a) => (a.backgroundColor ? { style: `background-color: ${a.backgroundColor}` } : {}),
  },
}
const Cell = TableCell.extend({ addAttributes() { return { ...this.parent?.(), ...cellBg } } })
const Header = TableHeader.extend({ addAttributes() { return { ...this.parent?.(), ...cellBg } } })

// 사진: 인라인 노드(<img data-type="figure" style="width:49%">) → 문단 정렬을 따르고 나란히 둘 수 있어요.
export const Figure = Image.extend({
  inline: true,
  group: 'inline',
  draggable: true,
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
}).configure({ inline: true, allowBase64: true })

// 편집 기호 ↵ : 편집 화면에만 보이고 저장 HTML에는 없어요. 폭 0이라 가운데 정렬이 밀리지 않아요.
const EditMarks = Extension.create({
  name: 'editMarks',
  addProseMirrorPlugins() {
    return [new Plugin({
      key: new PluginKey('editMarks'),
      props: {
        decorations(state) {
          const decos = []
          state.doc.descendants((node, pos) => {
            if (node.isTextblock && node.type.name !== 'codeBlock') {
              decos.push(Decoration.widget(pos + 1 + node.content.size, () => {
                const s = document.createElement('span')
                s.className = 'edit-mark'
                s.setAttribute('contenteditable', 'false')
                s.setAttribute('aria-hidden', 'true')
                return s
              }, { side: 1, ignoreSelection: true, marks: [], key: 'em' }))
            }
          })
          return DecorationSet.create(state.doc, decos)
        },
      },
    })]
  },
})

// 단축키 (콜백은 에디터 화면에서 넘겨줘요)
const Shortcuts = Extension.create({
  name: 'nurungjiShortcuts',
  addOptions() {
    return { onSave: () => {}, onLink: () => {} }
  },
  addKeyboardShortcuts() {
    const ed = this.editor
    const imgWidth = (w) => () => {
      const sel = ed.state.selection
      if (sel instanceof NodeSelection && sel.node.type.name === 'image') {
        const pos = sel.from
        const tr = ed.state.tr.setNodeMarkup(pos, undefined, { ...sel.node.attrs, width: w })
        tr.setSelection(NodeSelection.create(tr.doc, pos)) // 이어서 다른 폭을 바로 고를 수 있게 선택 유지
        ed.view.dispatch(tr)
        return true
      }
      return false
    }
    return {
      'Mod-s': () => { this.options.onSave(); return true },
      'Mod-e': () => ed.commands.setTextAlign('center') || true,
      'Mod-l': () => ed.commands.setTextAlign('left') || true,
      'Mod-r': () => ed.commands.setTextAlign('right') || true,
      'Mod-k': () => { this.options.onLink(); return true },
      'Mod-Enter': () => insertDividerAndParagraph(ed),
      'Alt-1': imgWidth('49%'),
      'Alt-2': imgWidth('32.3%'),
    }
  },
})

// Ctrl+Enter: 구분선 + 다음 문단(정렬·줄간격 승계). 코드 블록 안에서는 블록 탈출.
export function insertDividerAndParagraph(ed, variant = 'solid') {
  if (ed.isActive('codeBlock')) return ed.commands.exitCode()
  const { $from } = ed.state.selection
  const block = $from.node($from.depth)
  const attrs = { textAlign: block.attrs.textAlign || null, lineHeight: block.attrs.lineHeight || null }
  const end = $from.end($from.depth) + 1 // 지금 문단 바로 뒤
  ed.chain()
    .insertContentAt(end, [{ type: 'horizontalRule', attrs: { variant } }, { type: 'paragraph', attrs }])
    .command(({ tr }) => {
      // 새 문단 안으로 커서 이동
      const pos = Math.min(end + 2, tr.doc.content.size)
      tr.setSelection(TextSelection.near(tr.doc.resolve(pos)))
      return true
    })
    .scrollIntoView()
    .run()
  return true
}

export function buildExtensions({ onSave, onLink }) {
  return [
    StarterKit.configure({
      heading: { levels: [2, 3, 4] },
      code: false, // Ctrl+E를 가운데 정렬로 쓰므로 인라인 코드는 꺼요
      bulletList: false,
      orderedList: false,
      listItem: false,
      listKeymap: false,
      horizontalRule: false,
      link: { openOnClick: false, autolink: false, protocols: ['http', 'https'], HTMLAttributes: { rel: 'noopener noreferrer', target: '_blank' } },
    }),
    ListItem, NoRuleBullet, NoRuleOrdered,
    TextStyle, Color, BackgroundColor, FontSize,
    TextAlign.configure({ types: ['heading', 'paragraph'], alignments: ['left', 'center', 'right'] }),
    ParagraphLineHeight,
    Divider,
    Table.configure({ resizable: false }), TableRow, Cell, Header,
    Figure,
    CodeIndent,
    FormatPainter,
    EditMarks,
    Shortcuts.configure({ onSave, onLink }),
  ]
}

// 붙여넣은 HTML의 목록을 일반 문단으로 바꿔요 (• / 1. 글자로).
export function flattenPastedLists(html) {
  if (!/<(ul|ol)\b/i.test(html)) return html
  const doc = new DOMParser().parseFromString(html, 'text/html')
  doc.querySelectorAll('ul, ol').forEach((list) => {
    const ordered = list.tagName === 'OL'
    const frag = doc.createDocumentFragment()
    ;[...list.children].forEach((li, i) => {
      const p = doc.createElement('p')
      p.innerHTML = `${ordered ? `${i + 1}. ` : '• '}${li.innerHTML}`
      frag.appendChild(p)
    })
    list.replaceWith(frag)
  })
  return doc.body.innerHTML
}
