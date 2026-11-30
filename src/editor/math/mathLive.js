// MathLive <math-field> 준비 (처음 열 때만 불러와요)
// - 메뉴·가상 키보드 숨김, smartFence·자동 단축어·자동 완성 끔
// - Space를 눌렀을 때만 조립: 그 전까지는 친 글자 그대로(텍스트 모드로) 보여 주고, Space에 구조로 바꿔요.
import { linearToLatex } from './mathTools.js'

let loading = null
export function loadMathLive() {
  if (!loading) {
    loading = import('mathlive').then((m) => {
      m.MathfieldElement.fontsDirectory = '/mathlive/fonts'
      m.MathfieldElement.soundsDirectory = null
      return m
    })
  }
  return loading
}

// 구조를 바로 만드는 기본 키 조합(/, ^, _ 등)은 빼요. Space 조립으로만 만들어요.
const DROP = new Set(['/', '^', '_', 'alt+/', 'shift+^', '[Slash]', '[Digit6]'])

export function configureField(mf, { onEnter, onEscape, onEmptyBackspace, onToggle, onMoveOut }) {
  mf.smartFence = false
  mf.smartMode = false
  mf.smartSuperscript = false
  mf.inlineShortcuts = {}
  mf.popoverPolicy = 'off'
  mf.environmentPopoverPolicy = 'off'
  mf.menuItems = []
  mf.mathVirtualKeyboardPolicy = 'manual'
  mf.mathModeSpace = ''
  mf.scriptDepth = 3
  try { mf.keybindings = mf.keybindings.filter((k) => !DROP.has(k.key)) } catch (e) { /* 버전 차이 */ }

  let pending = '' // Space 전까지 친 글자
  let internal = false // 우리가 직접 넣는 중 (MathLive가 내보내는 beforeinput을 다시 받지 않게)
  const plain = { variantStyle: '', fontSeries: 'auto', fontShape: 'auto' } // 앞 글자의 굵게·정체가 옮지 않게
  const put = (latex, opts) => {
    internal = true
    try { mf.insert(latex, opts) } finally { internal = false }
  }

  function assemble() {
    if (!pending) return false
    const latex = linearToLatex(pending)
    const end = mf.position
    // 친 글자 구간(글자 하나 = 칸 하나)을 선택해서 구조로 한 번에 바꿔요
    mf.selection = { ranges: [[Math.max(0, end - pending.length), end]], direction: 'forward' }
    pending = ''
    put(latex, { insertionMode: 'replaceSelection', selectionMode: 'after', format: 'latex', mode: 'math', style: plain })
    mf.mode = 'math'
    return true
  }

  // Ctrl+B 굵게, Ctrl+I 정체↔기울임 (둘을 함께 쓸 수 있게 variantStyle 4가지로 관리)
  const isV = (v) => mf.queryStyle({ variantStyle: v }) === 'all'
  function toggleBold() {
    const next = isV('bold') ? 'up' : isV('bolditalic') ? '' : isV('up') ? 'bold' : 'bolditalic'
    mf.applyStyle({ variantStyle: next }, { operation: 'set' })
  }
  function toggleUpright() {
    const next = isV('up') ? '' : isV('bold') ? 'bolditalic' : isV('bolditalic') ? 'bold' : 'up'
    mf.applyStyle({ variantStyle: next }, { operation: 'set' })
  }

  mf.addEventListener('keydown', (e) => {
    const k = e.key
    const mod = e.ctrlKey || e.metaKey
    if (e.altKey && (k === '3' || e.code === 'Digit3')) { e.preventDefault(); e.stopPropagation(); assemble(); onToggle(); return }
    if (mod && (k === 'b' || k === 'B')) { e.preventDefault(); e.stopPropagation(); assemble(); toggleBold(); return }
    if (mod && (k === 'i' || k === 'I')) { e.preventDefault(); e.stopPropagation(); assemble(); toggleUpright(); return }
    if (k === 'Enter') { e.preventDefault(); e.stopPropagation(); assemble(); onEnter(); return }
    if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); assemble(); onEscape(); return }
    if (k === 'Backspace') {
      if (pending) { pending = pending.slice(0, -1); return } // 기본 삭제가 글자 하나를 지움
      if (!mf.value.trim()) { e.preventDefault(); e.stopPropagation(); onEmptyBackspace(); return }
      return
    }
    if (mod || e.altKey) { pending = ''; return }
    if (k.length === 1) {
      e.preventDefault()
      e.stopPropagation()
      typeChar(k)
      return
    }
    // 화살표·Home·End 등: 친 글자는 조립하지 않고 그대로 두되, 더는 조립 대상이 아님
    if (k.startsWith('Arrow') || k === 'Home' || k === 'End' || k === 'Tab') pending = ''
  }, true)

  // 한 글자 처리 (키보드 keydown과, 입력기·붙여넣기처럼 keydown 없이 오는 beforeinput 둘 다 여기로)
  function typeChar(k) {
    if (k === ' ') { assemble(); return }
    const sel = mf.selection
    const hasSel = sel && sel.ranges && sel.ranges.some(([a, b]) => a !== b)
    if (hasSel && '([|{'.includes(k)) {
      const wrap = { '(': '\\left(#@\\right)', '[': '\\left[#@\\right]', '|': '\\left|#@\\right|', '{': '\\left\\{#@\\right\\}' }[k]
      put(wrap, { selectionMode: 'after', format: 'latex' }) // 선택 후 괄호 키는 감싸기
      pending = ''
      return
    }
    // 텍스트 모드는 글자를 그대로 한 칸으로 받아요 (\ 는 \textbackslash 한 칸)
    put(k, { selectionMode: 'after', format: 'latex', mode: 'text', style: plain })
    pending += k
  }
  mf.addEventListener('beforeinput', (e) => {
    // MathLive가 스스로 내보내는 이벤트(isTrusted=false)는 무시하고, 실제 입력(키보드·입력기·붙여넣기)만 받아요
    if (internal || !e.isTrusted || e.inputType !== 'insertText' || !e.data) return
    e.preventDefault()
    e.stopPropagation()
    for (const ch of e.data) typeChar(ch)
  }, true)

  mf.addEventListener('move-out', (e) => {
    e.preventDefault()
    assemble()
    onMoveOut(e.detail?.direction)
  })
  mf.addEventListener('pointerdown', () => { pending = '' })

  // 리본에서 구조 넣기: 항상 수식 모드로, 첫 빈 칸(점선)에 커서
  function insertStructure(latex) {
    assemble()
    mf.mode = 'math'
    put(latex, { selectionMode: 'placeholder', format: 'latex', mode: 'math', focus: true, style: plain })
  }

  function command(c) {
    assemble()
    internal = true
    try { mf.executeCommand(c) } finally { internal = false }
    mf.focus()
  }

  return { assemble, insertStructure, command, hasPending: () => !!pending }
}
