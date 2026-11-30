// 수식 도우미: Space 조립용 변환, MathLive 전용 문법 → KaTeX, `$…$` 판정
import katex from 'katex'

// MathLive가 내놓는 전용 문법을 KaTeX가 읽는 표준 LaTeX로 바꿔요.
export function normalizeLatex(s) {
  return String(s || '')
    .replace(/\\placeholder(\[[^\]]*\])?\{[^{}]*\}/g, '{}')
    .replace(/\\mathbf\{\\mathbfit\{([^{}]*)\}\}/g, '\\boldsymbol{$1}') // 굵은 기울임
    .replace(/\\mleft/g, '\\left')
    .replace(/\\mright/g, '\\right')
    .replace(/\\mathbfit\{/g, '\\boldsymbol{')
    .replace(/\\bm\{/g, '\\boldsymbol{')
    .replace(/\\exponentialE/g, 'e')
    .replace(/\\imaginaryI/g, 'i')
    .replace(/\\differentialD/g, '\\mathrm{d}')
    .replace(/\\operatorname\{([a-zA-Z]+)\}/g, (m, n) => (['sin', 'cos', 'tan', 'log', 'ln', 'exp', 'max', 'min', 'lim'].includes(n) ? `\\${n}` : m))
    .trim()
}

export function katexOk(tex) {
  try {
    katex.renderToString(tex, { throwOnError: true })
    return true
  } catch (e) {
    return false
  }
}

// `$…$` 를 수식으로 바꿀지: 금액($100), \$, KaTeX 오류는 그대로 둬요.
export function dollarToMath(inner, before = '') {
  if (!inner || !inner.trim()) return false
  if (before === '\\') return false
  if (/^\s|\s$/.test(inner)) return false
  if (/^\d/.test(inner)) return false
  return katexOk(inner)
}

// Space를 눌렀을 때 조립: 친 글자 그대로였던 것을 LaTeX 구조로 바꿔요.
// a/b → \frac{a}{b}, x^12 → x^{12}, \eta_zz → \eta_{zz}, () [] || → 괄호 쌍, \pm 같은 명령은 그대로
const PAIRS = { '()': '\\left(#?\\right)', '[]': '\\left[#?\\right]', '||': '\\left|#?\\right|', '{}': '\\left\\{#?\\right\\}' }

function scripts(t) {
  // ^, _ 뒤의 덩어리를 {}로 감싸요. 이미 { 로 시작하면 그대로.
  return t.replace(/([\^_])(?!\{)((?:\\[a-zA-Z]+)|[^\^_\s{}]+)/g, '$1{$2}')
}
export function linearToLatex(s) {
  const t = String(s || '')
  if (!t) return ''
  if (PAIRS[t]) return PAIRS[t]
  // 괄호 쌍 안에 글자가 있으면: (abc) → \left(abc\right)
  const m = t.match(/^([([|])(.*)([)\]|])$/)
  if (m && PAIRS[m[1] + m[3]]) return PAIRS[m[1] + m[3]].replace('#?', linearToLatex(m[2]))
  const slash = t.indexOf('/')
  if (slash > 0 && slash < t.length - 1) return `\\frac{${linearToLatex(t.slice(0, slash))}}{${linearToLatex(t.slice(slash + 1))}}`
  // 명령 뒤에 바로 글자가 오면 띄어 써야 해요: \pmx → \pm x 는 사용자가 의도한 게 아닐 수 있어 그대로 둠
  return scripts(t)
}
