# 누룽지 노트 — 작업 규칙

이 저장소는 공개(Public)입니다. 이 파일과 PROGRESS.md에 개인 정보를 적지 않습니다.

1. 모든 설명·보고·화면 문구·주석은 한국어. 사이트 말투는 「~했어요」체.
2. 단계가 끝날 때마다 `PROGRESS.md`에 완료 항목·남은 일·결정 사항을 적는다.
3. 사용자가 시키지 않은 기능을 넣지 않는다. 기존 글 HTML과 데이터 형식의 하위 호환을 깨지 않는다.
4. 추측으로 완료라고 하지 않는다. 개발 서버에서 실제로 조작해 확인하고, 확인하지 못한 것은 못 했다고 보고한다.
5. GitHub 쓰기 기능은 `https://api.github.com/**`를 가로채는 모의 응답으로 검증한다. 테스트로 실제 저장소에 쓰지 않는다. 테스트 파일과 브라우저 저장 데이터는 끝나면 지운다.
6. 토큰·Secret을 코드, JSON, 커밋, 로그에 넣지 않고 사용자에게 대화창에 붙여 넣으라고 하지 않는다.
7. push 전에 `git pull --rebase`.
8. push 후 GitHub Actions 성공과, 실제 사이트의 번들 파일명이 로컬 빌드와 같은지까지 확인하고 보고한다.
9. 공개 데이터와 비공개 데이터는 화면에서 숨기는 것이 아니라 저장 위치 자체를 분리한다.
10. 라이트/다크, 데스크톱(1280px)·모바일(390px)에서 가로 스크롤 없이 동작하고, 버튼에 `aria-label`을 붙인다.
11. 명세에 없는 외부 서비스로 데이터를 보내는 기능을 넣을 때는 먼저 사용자에게 묻는다.
12. `.gitignore`: `node_modules`, `dist`, `*.local`, `.vite`, `.playwright-mcp`, `홈페이지_제작_프롬프트.md`.

**기술 스택**: Vite + React(자바스크립트) + react-router-dom(`createBrowserRouter`), TipTap 3, KaTeX, MathLive, DOMPurify, idb-keyval, html-to-image, marked, turndown(+gfm). 상태는 작은 모듈 + `useSyncExternalStore`. CSS는 순수 CSS 변수. 에디터·발행 모듈은 `lazy`/동적 import로 분리.

**명세**: 로컬의 `홈페이지_제작_프롬프트.md` (저장소에는 올리지 않음).
