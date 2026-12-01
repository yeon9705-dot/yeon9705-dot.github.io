// 공개 / 비공개 스위치 (에디터와 글 상세, 관리자만)
export default function VisibilitySwitch({ value, onChange, disabled }) {
  const isPublic = value !== false
  return (
    <div className="vis-switch" role="radiogroup" aria-label="공개 범위">
      <button type="button" role="radio" aria-checked={isPublic} className={isPublic ? 'on' : ''} disabled={disabled}
        onClick={() => !isPublic && onChange(true)} aria-label="공개">공개</button>
      <button type="button" role="radio" aria-checked={!isPublic} className={!isPublic ? 'on private' : ''} disabled={disabled}
        onClick={() => isPublic && onChange(false)} aria-label="비공개">🔒 비공개</button>
    </div>
  )
}
