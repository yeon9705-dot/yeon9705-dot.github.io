// 사이트 전체 설정. 이름·주소·메뉴를 여기서 바꿔요.
export const SITE = {
  name: '누룽지 노트',
  description: '누룽지 노트 · 연구 일지와 연구 실적',
  githubId: 'yeon9705-dot',
  accent: '#3182f6',
  // 「GitHub로 로그인」 중계 Worker 주소 (예: https://nurungji-auth.<이름>.workers.dev). 비어 있으면 토큰 입력만 보여요
  authWorker: 'https://nurungji-auth.yeon9705.workers.dev',
}

// 연구 일지 카테고리 (목록의 칩 순서)
export const CATEGORIES = ['연구 노트', '논문 리뷰', '시뮬레이션', '공지']

// 헤더 메뉴
export const NAV = [
  { to: '/', label: '홈', end: true },
  { to: '/about', label: '내 소개' },
  { to: '/journal', label: '연구 일지' },
  { to: '/papers', label: '논문 레이더' },
  { to: '/publications', label: '연구 실적' },
  { to: '/calendar', label: '캘린더' },
]

// Google 연결 (관리자 브라우저 전용: 논문 레이더 OAuth, 구글 캘린더)
// clientId는 Google Cloud의 「OAuth 클라이언트 ID(웹 애플리케이션)」. 공개돼도 되는 값이에요(Secret이 아님).
// 비어 있으면 연결 버튼이 설정 안내만 보여 줘요.
export const GOOGLE = {
  clientId: '',
}
