# 진행 상황

이 파일은 공개 저장소에 올라가요. 개인 정보는 적지 않아요.

## 완료

### 1단계. 뼈대 · 디자인 · 배포 (2026-11-30)
- Vite + React + react-router-dom(`createBrowserRouter`), `base: '/'`
- 경로: `/ /about /journal /journal/:id /publications /calendar /write /write/:id` + 404 (각 페이지는 아직 안내 문구만)
- 토스풍 디자인(배경 #f2f4f6, 흰 카드 반경 24px, 포인트 #3182f6, 읽기 폭 780px, 헤더 60px), Pretendard Variable·STIX Two Text는 npm 패키지로 자체 호스팅
- 다크 모드: 시스템 설정을 따르고 헤더 버튼으로 전환(localStorage `theme`)
- 모바일(720px 이하) 헤더 2줄, 아래 줄 가로 스크롤 메뉴, 현재 탭이 보이게 스크롤
- postbuild: 경로별 index.html, 공개 글별 index.html(제목·설명·og), 404.html, 비공개 글을 배포 posts.json에서 제외
- 보안: 빌드 결과에만 CSP meta, iframe 안에서는 그리지 않음, 링크 http(s)만 허용하는 `safeUrl`
- GitHub Actions 배포(Node 22, main push + 수동 실행)

**확인 결과 (실제 주소 https://yeon9705-dot.github.io)**
- `/ /about /journal /publications /calendar /write`: 직접 접속 200, 탭 제목 경로별로 맞음
- 실제 사이트 번들 `index-Dym9eSAW.js`, `index-1ec-Ue6a.css` = 로컬 빌드와 같음
- 모바일 390px·다크에서 가로 스크롤 없음, 헤더 2줄, 콘솔 오류 0, CSP meta 있음
- `/journal/<없는 id>`, `/write/<id>`, 없는 주소: 404.html이 응답(상태 404)하고 화면은 정상으로 그려짐. 실제 글 id 페이지는 글이 생기면 postbuild가 만들어 200이 됨

**배포 때 겪은 일**
- `아이디.github.io` 저장소는 만들자마자 기본 Pages(브랜치 배포)가 켜져서, 첫 배포 직후 원본 파일이 덮어 배포됨 → Pages 배포 방식을 GitHub Actions로 바꾸고 배포를 다시 실행해 해결

### 2단계. 공개 데이터와 홈(벤토) (2026-11-30)
- `useSiteData(name)` (`src/lib/siteData.js`): `/data/<name>.json`을 `cache: 'no-cache'`로 읽어 공유, 관리자 대기본(`site-data-pending:<name>`)은 `updatedAt` 비교로 자동 정리
- 데이터 파일 `about.json`, `publications.json`, `events.json` (형식은 명세대로, 지금은 비어 있음)
- 홈: [내 소개 | 연구 실적] / [최근 연구 일지 전체 폭] / [GitHub 잔디 전체 폭] / [캘린더 전체 폭]. 논문 레이더 칸은 없음
- 연구 일지 정렬 함수 `sortPosts` (`src/lib/posts.js`): 작성일 최신순 자리에서 「연구 노트」끼리만 제목 앞 날짜 코드 내림차순
- GitHub 잔디: 공개 API(토큰 없음), sessionStorage 1시간 캐시, 툴팁은 body 포털·화면 안으로 보정·클릭 고정, CSP `connect-src`에 API 주소 추가

**확인 결과 (개발 서버, 임시 예시 데이터로 확인 후 원래 빈 파일로 되돌림)**
- JSON을 바꾸면 홈에 반영: 실적 분류별 개수(2/1/1/1), 하이라이트 우선 최신 4건, 이번 주 띠 하루 2건 + 「+2」, 60일 안 일정 5건과 D-Day
- 연구 일지: 초안·비공개 글 제외, 정렬 261127 노트 → 리뷰 글 → 261125 노트 (명세대로)
- `javascript:` 링크는 표시하지 않음
- 대기본: 더 새로우면 대기본을 보여 주고 유지, 더 오래되면 삭제
- 빈 데이터 안내, events.json이 없을 때 「불러오지 못했어요」 안내
- 툴팁: 화면 안, body 아래, 클릭 고정, 바깥 클릭으로 닫힘
- 모바일 390px·다크: 1열, 가로 스크롤 없음. 빌드 결과(CSP 적용)에서 잔디 정상, 콘솔 오류 0

## 결정 사항
- 사이트 이름: 누룽지 노트 (설정 `src/config.js`에서 언제든 변경 가능)
- 논문 레이더 메뉴·경로는 만들지 않음 (8단계 사용 여부 미정. 쓰기로 하면 그때 추가)
- 다크 모드 깜빡임 방지 스크립트는 CSP 때문에 인라인 대신 `public/theme-init.js` 파일로 둠
- CSP에 `font-src 'self' data:`를 추가함 (명세 목록에는 없지만 글꼴을 자체 호스팅하기 때문)
- Admin 버튼은 4단계 전까지 "준비 중" 안내만 보여 줌

## 남은 일
- 내 소개 내용(이름, 소속, 한 줄 소개, 분야, 학력, 기술) 채우기: 사용자 정보 대기
- 3단계: 섹션 페이지
- 4단계 이후: 관리자 로그인·발행, 에디터, 공개/비공개
