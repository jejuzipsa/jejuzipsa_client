# 공개 메인 하단 사이트 관리자 링크 복구
## 2026-12-25 22:09 KST — 사용자 요청 및 구현 (누적)
- 기준 main a9e11488486ae48dcde9982d2eea086b334a8af4, 2026-12-25-public-home-promotion.md, scripts/portal-shell.html 기존 footer 관리자 로그인, public/app.js siteAdminEntry 역할 검사. 사용자: 우측 하단에 있던 사이트 관리 페이지 링크가 사라짐. 기존 포털 footer는 공개 랜딩 전환 CSS로 숨겨지고 공개 footer에는 관리자 링크가 없는 상태였음.
- 공개 메인 footer 우측에 작은 「사이트 관리자 ↗」 링크 복구, 기존 /?site-admin=1 직접 진입 재사용. PC/모바일 반응형 우측 정렬, 기존 서체 출처와 제목·카드·사진·로그인 보존. 상세 소개 화면의 콘텐츠 버튼 추가 없음. 링크는 접근 권한이 아니며 기존 사이트 관리자 계정 검증 및 OTP, 서버 권한 검사 그대로 유지. 신규 권한/인프라 없음.
- 정적 테스트와 브라우저 fixture에서 공개 메인 링크 위치, 실제 클릭 후 사이트 관리자 로그인, OTP 및 운영화면 연결 검수 추가. 생성본 일치 및 JS 구문, 로컬 npm test 139/139 통과. CI/AWS HTTPS 검수 예정. 기존 기록 보존.

## 2026-12-25 22:12 KST — 배포 및 검수 완료 (누적)
- b45a925448cf456d79a34780f388d3f5e869082f Client portal CI 51790092599, AWS website deploy 51790092396 모두 성공. 139/139, 1440×900 및 390×844 PUBLIC ADMIN LINK PASS, 관리자 로그인·OTP·운영 관리 및 기존 화면 회귀 검사 통과(격리 fixture). 운영 루트/관리 진입·test_page·배포 자산 HTTPS 파일 동일 확인. 실제 운영 관리자 로그인 및 실기기 직접 검수는 수행하지 않음.

## 2026-12-25 22:20 KST — 사용자 정정: 기존 Cognito Hosted UI로 복구 (누적)
- 사용자: 복구한 관리자 로그인 창은 기존 것과 다름. 원인 확인: 기존 포털 footer #admin-login 클릭은 startAwsLogin()으로 AWS Cognito /oauth2/authorize를 열었지만 지난 공개 링크 /?site-admin=1은 PC용 내부 직접 로그인 폼을 열었음.
- 공개 하단 링크를 /?site-admin=1&hosted=1로 수정. 기존 세션 확인 후 유효한 사이트 관리자이면 기존 운영 화면, 무세션 또는 다른 역할이면 기존 startAwsLogin() PKCE 흐름으로 연결. URL launch 플래그를 소모해 뒤로가기/새로고침 자동 반복 방지. 기존 PC 직접 /?site-admin=1, 일반 로그인·직접 OTP 및 기존 설정/권한 유지. 새 hosted 흐름에 한해 검증된 PKCE state와 함께 관리자 진입 의도를 유지하며 callback에서 서버 응답의 site_admin 역할 확인, 다른 역할은 거부. 실제 계정 ID/이메일·비밀번호·OTP는 Git 기록 금지.
- 앱 캐시 버전 갱신, 기존 로컬 테스트 fixture 경계 수정. 생성본 일치, 구문 검사, npm test 140/140 통과. PC/모바일 브라우저에서 공개 링크 실제 클릭→격리 Cognito authorize URL/PKCE 확인과 기존 직접 로그인 회귀 검사를 추가. AWS 배포 및 실제 HTTPS 결과 확인 예정.

## 2026-12-25 22:24 KST — Cognito 연결 수정 배포 및 확인 (누적)
- 6a2b81af872335f86aeb5aa466b8318ef0047612: Client portal CI 51791501248, AWS website deploy 51791501212 및 함께 트리거된 AWS backend deployment 51791501265 성공(백엔드 소스/권한 설정 변경 없음). 140/140 단위 검사 및 1440×900·390×844 PUBLIC ADMIN HOSTED LINK PASS, 기존 직접 로그인/OTP/운영 화면 회귀 통과(격리 fixture), PKCE state/관리자 의도 확인. AWS 공개 루트/관리 진입/별칭·배포 자산 HTTPS 일치. 별도 클라우드 브라우저는 운영 루트에서 HTTP 403 Site Unavailable을 받아 실제 Cognito 화면 및 운영 계정 로그인은 미검증. 고객/관리자 실제 식별정보 및 비밀은 기록하지 않음.
