# 공개 메인 전신 CI 및 청소관리 사진 중심 랜딩 구현
## 2026-12-25 18:21 KST — 구현 기록 (누적)
- 기준 main 9ef869e5ebceaaa34d5a7a7b22e40dd182283e69, cleaning-immersive-landing 및 BRAND_CI.md. 기존 공개 소개 카드/사례 게시판 방향을 사용자 최신 지시로 대체. 기존 기록 삭제 없이 누적.
- 메인 왼쪽에 기존 테두리 없는 흰색·검은 외곽선 전신 CI(test-page-ci.svg), 오른쪽에 영문 설명 / 제주집사 / 서비스 문구 세 줄. 기존 한라산체 파일의 상호 및 JEJUZIPSA 영문 글리프 존재 확인(fc-scan), 인위 볼드 없음. 최상단 헤더 JEJUZIPSA와 상호만 제주한라산체, 메인 설명 Arial 유지, 일반 UI 제주고딕. 상세 및 관리페이지 머리 CI 유지.
- 청소 소개 첫 화면은 기존 청소 사진을 가득 채우고 메인과 동일한 좌측 제목/우측 4개 가격표 링크, 모바일 세로로 배치. 가격 링크는 첫 화면에만 존재. 이후 자연 스크롤에 기존 메인 실내 배경을 대형 사진으로 재사용하고 짧은 카피만 표기. 실제 시공 사례로 표현하지 않음. 추후 승인된 이미지/영상 섹션을 이어서 추가할 수 있도록 공통 미디어 레이아웃 구성. 새 사진/영상 파일 없음, 사례 게시판 및 준비중 영역 제거.
- 기존 46개 항목(단발/정기 협의), 세부 가격표, 모바일 더보기/햄버거, 메인 카드 사진/반전/흰 오버레이/이미지 재사용, 기존 인증·OTP·관리페이지·데이터 API·AWS 권한 유지. 공개 CSS/HTML/JS와 생성기·검수 코드만 변경.
- 로컬 생성본 일치, Node 구문 검증 및 130/130 테스트 통과. CI 브라우저 1440×900 및 390×844에서 실제 한라산체 glyph(CDP), 전신 CI/문구 위치, 첫 화면 4개 링크, 스크롤, 각 분류 가격표, 뒤로/앞으로, 기존 인증/관리 흐름 검사 추가. AWS 운영 배포/HTTPS 결과 확인 후 이어서 기록 예정.

## 2026-12-25 18:22 KST — 브라우저 서체 검사 실패 및 수정 (누적)
- 51762170112의 PC 실제 CDP 글리프 검사에서 헤더 JEJUZIPSA가 JejuGothic으로 렌더링됨. 공용 #jz-preview a의 font:inherit가 단순 ci-wordmark 클래스보다 우선했음. AWS 배포는 verify 실패로 자동 중단되어 운영 변경 없음.
- 헤더 전용 규칙에 한라산체/정자/자간을 명시하여 원인 제거. CSS 버전 갱신 및 정적 검사 추가. CDP 글리프 검사를 유지하고 재검증/재배포.

## 2026-12-25 18:25 KST — 운영 배포 및 회귀 검사 확인 (누적)
- 구현 854fe37637c315a7234b2736d61d93dfc56d7d0d, 서체 cascade 수정 833337b2eebfd5259f400abdfac2974237e51b95. AWS website deploy 51762320732 및 Client portal CI 51762320689 모두 success.
- 130/130 통과. 1440×900 및 390×844 Chromium fixture에서 FULL CI + HALLASAN GLYPHS PASS(실제 한라산체 glyph, 전신 CI 가로 배치), IMMERSIVE LANDING SCROLL PASS(첫 화면 네 가격 링크, 이후 사진 스크롤), INTRO + HERO REUSE PASS, CLEANING CATALOG PASS(46개), NAV PASS, ADMIN NAV PASS 기록 확인. 기존 공개/인증/관리 및 뒤로/앞으로 동작 유지.
- AWS 18:24:30 KST HTTPS 검증 로그: Website and test page uploaded and HTTPS content verified. 서비스 사진 WebP 3개 본문 및 Content-Type 검증 완료. 기존 사진, 폰트, 운영 권한 유지, 새 이미지/영상 및 실제 고객 데이터 추가 없음.
- 자동 브라우저 fixture 및 운영 HTTPS 응답 일치 검증까지 완료. 실물 PC/폰의 육안·실제 계정 로그인 검증은 별도로 수행하지 않음.
