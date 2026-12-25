# 2026-12-25 12:39 KST (사용자 캡처 시각 기준)
- 위탁관리 상체와 청소관리 하체가 같은 가로 위치에 있어 한 사람처럼 보이는 문제.
- 청소관리 카드 사진만 좌우 반전 제안. 모바일 하단 크롭 유지, 문구·화살표·좌측 어두운 그라데이션 및 다른 카드 유지. 원본과 상세 배너 유지 권장.
- public/test-page.css 확인: .jz-bg-2 및 650px 이하 하단 정렬 규칙 존재. 구현 및 배포는 아직 미실시.

## 2026-12-25 12:53:14 KST — 구현
- 사용자 확정: PC·모바일 청소관리 카드 사진 레이어만 좌우 반전; 모바일 하단 100%, PC 중앙, 원본 WebP 및 상세 배너 보존. 분리 pseudo-element scaleX(-1), 그라데이션 방향 반대로 보정하여 좌측 어두운 대비 유지, 문구·화살표·다른 카드 변형 없음. CSS v=7. 브라우저 계산값 회귀 검사 추가. 기존 권한 및 API 변경 없음. 배포/검증 결과 별도 기록.

## 2026-12-25 12:55:54 KST — AWS 검증 완료
- 커밋 3b4728df1664dd5927fb5c0f1024d6d4fd962404, AWS run 51720262279 성공. 128/128, PC 1440×900 및 모바일 390×844 CLEANING MIRROR PASS, CROP PASS(50/50/50 & 50/100/50). 사진만 matrix(-1,0,0,1,0,0); 카드/문구/화살표 및 다른 카드 변형 없음. 운영 HTTPS HTML/CSS 및 이미지 일치. 실제 스마트폰 수동 육안 검수 미실시.
- 2026-12-25T03:55:13.8115313Z Versioned service photo HTTPS content and WebP type verified: test-page-management.webp
- 2026-12-25T03:55:14.4871270Z Versioned service photo HTTPS content and WebP type verified: test-page-property.webp
- 2026-12-25T03:55:15.1389582Z Versioned service photo HTTPS content and WebP type verified: test-page-cleaning.webp
- 2026-12-25T03:55:15.1390769Z Website and test page uploaded and HTTPS content verified.
- 2026-12-25T03:55:22.1975210Z Map same-origin embedding headers verified.
- 2026-12-25T03:55:28.7813877Z Roadview same-origin embedding headers verified.
