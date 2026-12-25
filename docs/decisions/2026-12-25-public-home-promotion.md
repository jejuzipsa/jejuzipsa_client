# 공개 홈페이지 운영 루트 승격

## 2026-12-25 20:33 KST — 구현 및 검증 계획
- 기준 main 921680e2db02db86ac66252002c8ddf073038753 및 2026-12-25 immersive-landing-implementation. 사용자 요청: 현재 완성된 테스트 홈페이지를 실제 jejuzipsa.kr 메인으로 교체.
- 기존 운영 root(/)와 /test_page를 같은 공개 홈페이지 생성본으로 배포, 해시 주소 및 테스트 URL 유지. 홈페이지 테스트 문구를 제거. 기존 승인 디자인/사진/서체/가격표 변경 없음.
- 건물관리 직접 접속은 /?manage=1, 기존 /?site-admin=1 및 Cognito OAuth 콜백 /?code=... 또는 /?error=... 처리 유지. OAuth 등록 redirect/logout URI는 기존 / 그대로, 인증 성공 후 관리 진입 URL을 명시. URL은 화면 선택일 뿐 인증이나 권한으로 취급하지 않음. 기존 서버 검증, OTP, 세션/권한 및 로그아웃 유지. 보호된 뷰는 인증 전 숨김.
- 기존 portal HTML을 scripts/portal-shell.html 템플릿으로 보존하고 index.html과 test_page를 동일하게 생성. AWS S3 기존 allowlist 객체만 쓰고 index.html 마지막 업로드. root/관리 진입/테스트 alias HTTPS 본문 일치 검증 추가. AWS 신규 리소스/권한/DNS/고객 데이터 변경 없음. 기존 noindex 정책 유지(별도 SEO 결정 없음).
- 로컬 기존 브랜드 시험은 공개 영문 로고까지 금지하던 범위가 아니므로 기존 관리 마크업 범위에 한정하여 종전 관리 화면의 한글 표시 검사를 유지. PC/모바일 root 시작, alias, 직접 관리 및 관리자, 세션, 로그인 OTP, 재로드, 뒤로/앞으로, 기존 46개 가격표 및 사진 동작 검증 예정. 배포 후 결과 누적.
- 로컬 생성본 일치, Node 구문 및 131/131 단위 테스트 통과.

## 2026-12-25 20:36 KST — 배포 및 검증 완료 (누적)
- 구현 9dcc63df46e27ce71c1597721e25b73109013727; AWS website deploy 51778535546 및 Client portal CI 51778535496 success.
- 131/131 단위 테스트 및 1440×900·390×844 Chromium fixture ROOT PROMOTION + DIRECT MANAGEMENT PASS, FULL CI + HALLASAN GLYPHS PASS, CLEANING CATALOG PASS(46개), NAV PASS, ADMIN NAV PASS. 기존 OTP, 로그인 상태 확인/복구, 직접 관리 URL 및 재로드, 관리/공개 이력 검증.
- 운영 AWS 로그 20:35:04 KST Public root and direct management entry HTTPS content verified. 20:35:19 KST Website and test page uploaded and HTTPS content verified. root/관리 query/기존 test_page 생성본 일치. 기존 S3 객체 및 권한 그대로.
- 실제 계정 로그인/실물 스마트폰 및 Cognito 실제 hosted 로그인은 별도 미검증. 자동 테스트 및 운영 HTTPS 응답 비교까지 완료. noindex 유지.
