// 사이트 전체 설정. 이름·주소·메뉴를 여기서 바꿔요.
export const SITE = {
  name: '누룽지 노트',
  description: '누룽지 노트 · 연구 일지와 연구 실적',
  githubId: 'yeon9705-dot',
  accent: '#3182f6',
}

// 연구 일지 카테고리 (목록의 칩 순서)
export const CATEGORIES = ['연구 노트', '논문 리뷰', '시뮬레이션', '공지']

// 헤더 메뉴. 쓰지 않는 기능(논문 레이더 등)은 넣지 않아요.
export const NAV = [
  { to: '/', label: '홈', end: true },
  { to: '/about', label: '내 소개' },
  { to: '/journal', label: '연구 일지' },
  { to: '/publications', label: '연구 실적' },
  { to: '/calendar', label: '캘린더' },
]
