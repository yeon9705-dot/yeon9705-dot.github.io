// 수식을 편집하는 동안 툴바 자리에 뜨는 [수식] 리본.
// 리본을 눌러도 수식 칸의 포커스·커서가 유지되게 mousedown 기본 동작을 막아요.
import { useState } from 'react'
import { useActiveMath } from './mathStore.js'

const SYMBOLS = [
  ['α', '\\alpha'], ['β', '\\beta'], ['γ', '\\gamma'], ['δ', '\\delta'], ['ε', '\\varepsilon'], ['θ', '\\theta'], ['λ', '\\lambda'], ['μ', '\\mu'],
  ['π', '\\pi'], ['σ', '\\sigma'], ['φ', '\\varphi'], ['ω', '\\omega'], ['Δ', '\\Delta'], ['Ω', '\\Omega'], ['η', '\\eta'], ['χ', '\\chi'],
  ['±', '\\pm'], ['×', '\\times'], ['·', '\\cdot'], ['÷', '\\div'], ['≤', '\\leq'], ['≥', '\\geq'], ['≠', '\\neq'], ['≈', '\\approx'],
  ['∝', '\\propto'], ['∞', '\\infty'], ['∂', '\\partial'], ['∇', '\\nabla'], ['→', '\\to'], ['⇒', '\\Rightarrow'], ['↔', '\\leftrightarrow'], ['∈', '\\in'],
]
const STRUCT = [
  ['분수', '\\frac{#?}{#?}', 'a/b'],
  ['위첨자', '#@^{#?}', 'x²'],
  ['아래첨자', '#@_{#?}', 'x₁'],
  ['근호', '\\sqrt{#?}', '√'],
  ['n제곱근', '\\sqrt[#?]{#?}', 'ⁿ√'],
  ['적분', '\\int_{#?}^{#?}', '∫'],
  ['합', '\\sum_{#?}^{#?}', 'Σ'],
  ['곱', '\\prod_{#?}^{#?}', 'Π'],
  ['극한', '\\lim_{#?}', 'lim'],
  ['소괄호', '\\left(#?\\right)', '( )'],
  ['대괄호', '\\left[#?\\right]', '[ ]'],
  ['중괄호', '\\left\\{#?\\right\\}', '{ }'],
  ['절댓값', '\\left|#?\\right|', '| |'],
  ['햇', '\\hat{#?}', 'â'],
  ['바', '\\bar{#?}', 'ā'],
  ['벡터', '\\vec{#?}', 'v⃗'],
  ['점', '\\dot{#?}', 'ȧ'],
  ['물결', '\\tilde{#?}', 'ã'],
  ['행렬 2×2', '\\begin{pmatrix}#?&#?\\\\#?&#?\\end{pmatrix}', '(2×2)'],
  ['행렬 3×3', '\\begin{bmatrix}#?&#?&#?\\\\#?&#?&#?\\\\#?&#?&#?\\end{bmatrix}', '[3×3]'],
]
const MATRIX = [
  ['위에 행 추가', 'add-row-before', '행↑'], ['아래에 행 추가', 'add-row-after', '행↓'], ['행 삭제', 'remove-row', '행✕'],
  ['왼쪽에 열 추가', 'add-column-before', '열←'], ['오른쪽에 열 추가', 'add-column-after', '열→'], ['열 삭제', 'remove-column', '열✕'],
]

function B({ label, onClick, children, wide }) {
  return (
    <button type="button" className={`tb-btn${wide ? ' wide' : ''}`} aria-label={label} title={label}
      onMouseDown={(e) => e.preventDefault()} onClick={onClick}>{children}</button>
  )
}

export default function MathRibbon() {
  const m = useActiveMath()
  const [tex, setTex] = useState(null)
  const [gallery, setGallery] = useState(false)
  if (!m) return null
  return (
    <div className="toolbar math-ribbon" role="toolbar" aria-label="수식 도구">
      <span className="ribbon-tag">수식</span>
      <B label="완료 (Enter)" onClick={() => m.done()}>완료</B>
      <B label={m.isBlock ? '인라인으로 (Alt+3)' : '블록으로 (Alt+3)'} onClick={() => m.toggle()}>{m.isBlock ? '인라인' : '블록'}</B>
      <B label="TeX 원문" onClick={() => setTex((t) => (t === null ? m.getLatex() : null))}>TeX</B>
      <span className="tb-sep" />
      <div className="tb-pop-wrap">
        <B label="기호 갤러리" onClick={() => setGallery((g) => !g)}>Ω±</B>
        {gallery && (
          <div className="tb-pop symbol-grid" role="menu" aria-label="기호">
            {SYMBOLS.map(([s, l]) => <B key={l} label={l} onClick={() => m.insert(l)}>{s}</B>)}
          </div>
        )}
      </div>
      <span className="tb-sep" />
      {STRUCT.map(([label, latex, icon]) => <B key={label} label={label} onClick={() => m.insert(latex)}>{icon}</B>)}
      <span className="tb-sep" />
      {MATRIX.map(([label, cmd, icon]) => <B key={cmd} label={label} onClick={() => m.command(cmd)}>{icon}</B>)}
      {tex !== null && (
        <div className="tex-box">
          <textarea value={tex} onChange={(e) => setTex(e.target.value)} aria-label="TeX 원문" rows={2} />
          <button type="button" className="btn" aria-label="TeX 원문 적용" onMouseDown={(e) => e.preventDefault()}
            onClick={() => { m.setLatex(tex); setTex(null); m.mf.focus() }}>적용</button>
        </div>
      )}
    </div>
  )
}
