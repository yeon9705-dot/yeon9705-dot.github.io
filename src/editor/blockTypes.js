// 문단 유형 이름과 실제 보이는 크기 (툴바·서식 복사가 함께 씀)
// 크기는 styles.css의 `.post-body h2/h3/h4`와 같게 유지해요.
export const BLOCK_TYPES = [
  { value: 'p', label: '본문', pt: 12, level: null },
  { value: 'h2', label: '소제목 1', pt: 19, level: 2 },
  { value: 'h3', label: '소제목 2', pt: 15, level: 3 },
  { value: 'h4', label: '소제목 3', pt: 13, level: 4 },
]

export function blockTypeOf(node) {
  return node.type.name === 'heading' ? `h${node.attrs.level}` : 'p'
}
