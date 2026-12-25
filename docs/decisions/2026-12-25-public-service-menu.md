# 2026-12-25 12:14:04 KST — 고객용 서비스 메뉴와 내부 물건관리 분리
- 사용자 확정 공개 순서: 위탁관리 → 청소관리 → 시설물관리. 시설물은 방수·타일 수리·벽체 수리 등 건물 내부 일체 수선. 기존 물건관리(임장·매물관리)는 고객 공개 서비스에서 제외. 메인 소개 문구에서 부동산 항목 제거. 시설물 메뉴의 수리 범위와 가격표/시공 사례/영상 자리 제공(가격 미확정).
- 기존 #division-2 청소관리 주소 및 인증·이력 JS 유지; #division-1은 시설물관리로 전환. 기존 건물 외관 사진(test-page-property.webp)은 시설물 카드에 임시 재사용하며 실제 시공 사례가 아님. 추후 승인된 수리 사진으로 교체.
- [내 물건 관리]는 별도 물건관리 권한이 있는 계정만 관리페이지 버튼 바로 왼쪽에 동일 디자인 표시. 현재 backend/portal.cjs의 sessionFeatures에는 물건관리 권한 없음, RealEstateManager는 기획 단계로 운영 페이지/권한 API 미구현. 실제 서버 발급 권한 및 별도 접근 제어/경로 구현 전 버튼 미노출(관리자라는 이유만으로 권한 부여하지 않음). RealEstateManager 연동 요구 기록 c2dd21758e0bcf134aa4c5d657dc666db7718e2f. 기존 운영 인증·IAM·사용자 권한 변경 없음.
- 버전 v=5로 변경, PC/모바일 메뉴 순서 및 시설물 탭, 기존 오버레이/인증 검증 추가. 결과 후속 기록.

## 2026-12-25 12:16:31 KST — 배포 및 검증 완료
- 기능 커밋 05c9edee192b0896d4214dfb8a3a85d17c64599e, AWS run 51715351886 성공. PC 1440×900 / 모바일 390×844 메뉴 순서, 시설물 탭, 내부 권한 미구현 시 버튼 미표시, 20% 오버레이, 기존 로그인·OTP·이력 회귀 검사 통과. Node 128/128.
- 운영 HTTPS 로그: 2026-12-25T03:15:53.8128599Z Website and test page uploaded and HTTPS content verified. / 2026-12-25T03:16:00.4245730Z Map same-origin embedding headers verified. / 2026-12-25T03:16:06.5502936Z Roadview same-origin embedding headers verified.. 실제 스마트폰/운영 계정 시각 확인은 미실시. 내부 물건관리 버튼은 실제 서버 권한 및 운영 웹 경로 구현 후 연결. 사진은 기존 건물 사진 임시 재사용.

## 2026-12-25 12:22:46 KST — 시설물관리 카드 사진 교체
- 사용자 확정: 바닥 타일을 교체하는 남자 작업자 이미지. AI 생성 대표 이미지(실제 고객·시공 사례 아님), 실내 바닥 수선 작업 중심. 1000×667 WebP, 47,788바이트. 기존 시설물관리 카드 및 상세 배너의 test-page-property.webp 키 재사용; URL v=2, CSS v=3으로 캐시 갱신. 기존 메인 배경, 카드 문구·순서, CI, 인증·OTP, 운영 권한 및 API 변경 없음. 기존 외관 사진 임시 사용 결정을 이 기록으로 대체하고 이전 이력 보존. 브라우저 회귀 검사에 이미지 URL·디코딩·크기 확인 추가. AWS 기존 배포 경로 사용, IAM 확대 없음. 배포 검증 결과 별도 누적.

## 2026-12-25 12:24:09 KST — 사용자 지정 이미지로 변경 (최신 결정)
- 사용자가 별도 제공한 1344×756 AI 생성 타일 교체 사진을 최종 선정. 이전에 생성한 시안은 배포하지 않음. 우측 하단 나노바나나 별 표시만 AI 보정 후 원본에 해당 부분만 합성, 나머지 구도·작업자·도구 보존. 배포용 1000×563 WebP 46,676바이트. 기존 시안 대신 이 이미지를 기존 시설물관리 카드/상세 배너에 적용. 실제 시공 사례 아님. 캐시 버전 및 회귀 검사 계획은 유지. 앞 기록의 이미지 크기와 선정 내용은 이 최신 기록으로 대체. 원본 파일 미변경.

## 2026-12-25 12:26:19 KST — 시설물관리 적용 검증
- 커밋 cb03d8f673182eb2a8144f0fa5ef072a60c0a62a, AWS run 51716642543: PC 1440×900, 모바일 390×844 headless 브라우저 이미지 디코딩(FACILITY PHOTO PASS), 기존 회귀 128/128, 인증 fixture 기반 내비게이션 통과. 12:25:49 KST 실제 운영 HTTPS versioned image 파일 바이트·Content-Type 일치, 전체 사이트 HTTPS 일치. 지도/로드뷰 헤더 확인. 실제 스마트폰 및 운영 계정 직접 로그인 시각 검수는 미실시.

## 2026-12-25 12:26:39 KST — 청소관리 이미지 교체
- 사용자 지정 AI 생성 사진: 제주 바다·돌담이 보이는 실내 바닥 청소 작업자. 앞 시설물관리 사진과 동일하게 우측 하단 별 표시 부분만 AI 보정·국소 합성하고 나머지 원본 구도 보존. 1000×563 WebP 63,842바이트; 기존 test-page-cleaning.webp 키 및 카드/상세 배너 재사용, 이미지 v=2 및 CSS v=4. 실제 촬영·고객 시공 사례 아님. 기존 위탁관리와 시설물관리 이미지, 영업 메뉴 순서·CI·인증·OTP·운영 권한 유지. 이미지 URL 및 디코딩 PC/모바일 검사와 버전 포함 HTTPS 바이트 검증 추가. Git 누적 및 AWS 기존 배포 방식 유지, IAM 변경 없음. 원본 미변경. 배포 검증 별도 누적.

## 2026-12-25 12:29:51 KST — 청소관리 적용 검증
- 커밋 50f9701c438a9775a9684ecc904478466600bd92, AWS run 51716970165: PC 1440×900·모바일 390×844에서 청소/시설 이미지 모두 디코딩 성공, 일반 회귀 128/128 통과. 12:29:14~15 KST 시설·청소 versioned WebP 운영 HTTPS 바이트 및 Content-Type 일치, 사이트 HTTPS 검증 완료. 지도/로드뷰 임베딩 헤더 확인. 실제 스마트폰/운영 계정 수동 검수 미실시.

## 2026-12-25 12:30:34 KST — 위탁관리 이미지 교체 및 3종 확정
- 사용자 지정 AI 생성 사진: 제주 돌담·한라산 풍경의 건물 앞에서 태블릿을 든 관리 담당자. 우측 하단 별 모양 표시 부분만 AI 보정·국소 합성, 나머지 사진 내용 및 구도 보존. 1000×563 WebP 87,830바이트. 기존 test-page-management.webp 키, 카드 및 상세 배너 재사용, 이미지 v=2·CSS v=5. 위탁관리/청소관리/시설물관리 세 대표 사진 모두 사용자 선택으로 확정; 실제 고객 건물이나 시공 사례의 증빙 사진이 아님. 기존 전체 배경 및 CI·메뉴 순서·로그인/OTP·권한 유지. 기존 자산 배포 허용 범위와 IAM 변경 없음. PC/모바일 이미지 URL·디코딩 회귀 및 버전 URL의 운영 HTTPS 바이트·Content-Type 검증. 검증 결과 별도 누적.

## 2026-12-25 12:32:54 KST — 최종 3종 사진 AWS 검증 완료
- 커밋 c52a6aea0b0bc58eba644150c252224cec35d0dd, AWS run 51717463120 및 Client portal CI 51717463035 성공. 128/128 테스트. PC 1440×900, 모바일 390×844 MANAGEMENT/CLEANING/FACILITY PHOTO PASS; 기존 인증 fixture 및 내비게이션 회귀 포함. 운영 로그:
- 2026-12-25T03:32:26.6536378Z Versioned service photo HTTPS content and WebP type verified: test-page-management.webp
- 2026-12-25T03:32:27.3551175Z Versioned service photo HTTPS content and WebP type verified: test-page-property.webp
- 2026-12-25T03:32:28.0076090Z Versioned service photo HTTPS content and WebP type verified: test-page-cleaning.webp
- 2026-12-25T03:32:28.0076923Z Website and test page uploaded and HTTPS content verified.
- 2026-12-25T03:32:35.0308255Z Map same-origin embedding headers verified.
- 2026-12-25T03:32:41.2061257Z Roadview same-origin embedding headers verified.
- 실제 운영 HTTPS에서 세 versioned WebP 파일의 바이트 및 Content-Type 확인. 실제 스마트폰/운영 계정 직접 로그인 시각 검증은 미실시. 대표 이미지 합계 198,348바이트. 기존 메인 사진, 메뉴 기능, IAM 및 인증 변경 없음.

## 2026-12-25 12:34:21 KST — 모바일 청소관리 카드 이미지 초점 조정
- 사용자 모바일 캡처 확인: 가운데 기준 cover로 청소 헤드 및 바닥 하단이 잘림. 기존 650px 이하 반응형 구간에서 청소관리 카드(.jz-card.jz-bg-2)만 background-position:center bottom 지정, 원본 이미지의 아래쪽을 보존하고 위쪽을 더 잘라 청소 작업 동작을 강조. 위탁·시설 카드, PC 전체, 상세 배너, 원본 이미지, CI, 인증/OTP/권한 및 메뉴 순서 변경 없음. CSS URL v=6. PC/모바일 실제 CSS 계산값 회귀 검사 추가. 기존 AWS IAM 변경 없음. 검증 결과 별도 누적.

## 2026-12-25 12:35:35 KST — 검수 스크립트 보정 (실패 이력 보존)
- AWS run 51717932088: 128/128 일반 테스트 통과, 브라우저 PC 단계에서 CSSOM이 동일한 두 레이어 위치를 단일 50%로 반환하여 검사 배열 길이 가정 오류로 실패; 배포 단계 실행 전 중단, 운영 상태 미변경. CSS 구현은 그대로 두고 CSSOM 단일/복수 표현 및 동등 키워드를 모두 검증하도록 회귀 검사 수정 후 재실행.

## 2026-12-25 12:37:36 KST — 모바일 청소관리 크롭 검증 완료
- 수정 커밋 c3e258f3d27274be0413b4d8855d8c398a79f90b, AWS run 51718072548 및 CI 51718072599 성공. 일반 테스트 128/128; 실제 headless 브라우저 PC 1440×900 위치 50/50/50%, 모바일 390×844 위치 50/100/50% 확인(CLEANING CROP PASS). 운영 HTTPS 자산 및 HTML 일치 검증 완료. 실기기 육안 검수 미실시. 변경 없음: 원본 사진, 다른 카드, 인증 및 IAM.
- 2026-12-25T03:37:04.8365470Z Versioned service photo HTTPS content and WebP type verified: test-page-management.webp
- 2026-12-25T03:37:05.4737669Z Versioned service photo HTTPS content and WebP type verified: test-page-property.webp
- 2026-12-25T03:37:06.1087820Z Versioned service photo HTTPS content and WebP type verified: test-page-cleaning.webp
- 2026-12-25T03:37:06.1089169Z Website and test page uploaded and HTTPS content verified.
- 2026-12-25T03:37:13.4773789Z Map same-origin embedding headers verified.
- 2026-12-25T03:37:20.2993549Z Roadview same-origin embedding headers verified.
