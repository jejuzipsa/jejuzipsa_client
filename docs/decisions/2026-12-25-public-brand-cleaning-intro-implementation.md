# 공개 홈페이지 브랜드 정합 및 청소 소개 → 가격표 구현

## 2026-12-25 18:00 KST — 구현 및 검증 계획 (누적)
- 기준 main: `36592ccc9b3208fd493c4916d4e4cc12131d6550`. 기존 2026-12-25 public-ui-subtle-selection, cleaning-introduction-navigation, cleaning-public-catalog-implementation 결정 및 관리페이지 `public/index.html`, `public/style.css` 기준.
- 새 색상 체계를 도입하지 않는다. 기존 관리페이지의 머리 CI `dolhareubang-head.svg`, 회색/검정/흰색에 가까운 기존 디자인 토큰과 clean-day hover `#e8edf3`, selected `#dfe8f1`, border `#71849c` 재사용. 공개 메인 사진과 카드 배치/좌우반전/모바일 크롭 및 흰 오버레이 20% 유지, 색조만 중립화.
- 기존 배경은 화면 이동 시 display:none 되는 요소의 CSS URL에 종속되고 선행 로드가 없었다. 원인은 코드 경로 분석이며 실제 운영 네트워크/페인트 지연은 미계측. 동일 URL의 eager 이미지 레이어를 공개 영역 내 유지하고 preload하여 재진입 때 이미지 객체 및 디코드 재사용. 본문 및 카드 불투명도 유지.
- 공개 메인 → 청소관리 소개 → 공용부 정기청소/공용부 특별청소/건물 외부청소/호실별 청소 각각의 가격표. 46개 항목, 정기/단발 가격 모두 협의. 카테고리별 SVG 재사용, 사진 없이 모바일 더보기 및 햄버거 유지. 회사소개 메뉴 제거. 실제 사례의 사진/영상 등록 공간은 미디어 미등록 상태로 숨겨 둔다.
- 이전 가격표 첫 카테고리 탭 주소는 호환 유지, 개별 카테고리 URL 유지. 운영 관리페이지와 인증 소스, API, AWS 권한 및 고객 데이터 변경 없음.
- 로컬 생성본 일치, Node 구문 및 130개 단위 테스트 통과. PC 1440×900 및 모바일 390×844 Chromium 회귀 검사는 기존 AWS 배포 workflow에서 실행되도록 보강했다. 소개/분류 이동, 46개 상품, 머리 CI, 선택색, hero 재사용 및 뒤로/앞으로/로그인 OTP fixture 검사. 운영 배포 결과는 이후 확인하여 누적 기록한다.

## 2026-12-25 18:03 KST — 배포 검증 완료 (누적)
- 구현 커밋 `a2830d7c2e8a88ff79aa27924f897ba67360c8a1` main 반영. GitHub Actions AWS website deploy 51759490294 및 Client portal CI 51759490365 모두 success.
- 자동 테스트 130/130. 브라우저 fixture 1440×900, 390×844 양쪽 INTRO + HERO REUSE PASS, CLEANING CATALOG PASS (46개), NAV PASS, ADMIN NAV PASS. 기존 OTP/자동 로그인 및 관리자/보고서/팝업/이력 검증 유지. 메인 복귀 시 동일 이미지 객체 및 추가 resource timing 요청 없음 확인.
- AWS 배포 로그 18:02:40 KST: Website and test page uploaded and HTTPS content verified. 기존 서비스 사진 3개 WebP 본문 및 Content-Type 성공. 기존 AWS 배포 권한 변경 없음.
- 실제 고객 계정/실물 스마트폰 및 별도 운영 브라우저 렌더링/페인트 시간은 검증하지 않았으며, 자동 검사와 운영 HTTPS 응답 일치까지 확인했다.
