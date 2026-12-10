# C0086

## C0086 — 건물 목록 축약 페이지 번호 / 0.1.30
2026-12-10 22:59:32 KST | 기준 82d7a771815777bf5fd4965df5145e72af59a018. 사용자 정정: 1~10 묶음 대신 첫/끝 페이지 고정, 현재 페이지 및 앞뒤 1개만 표시, 중간 생략점, 현재 번호 볼드, 좌우 처음/이전/다음/마지막 버튼(« ‹ › »). 예: « ‹ 1 … 6 7 8 … 15 › ». PC·모바일 동일, 5개 건물/페이지 및 지도 위치·기존 카드/CI 유지. 경계에서 중복 번호 제거 및 이동 버튼 비활성, 생략점은 비조작 텍스트. aria-current 및 버튼 접근성 라벨, 모바일 폭 조정. 테스트 갱신, 웹 실제 표시 검증 필요. 지도 인증 및 인프라 변경 없음. 참고 public/app.js, public/style.css, tests/building-pagination.test.mjs 및 https://developer.mozilla.org/en-US/docs/Web/Accessibility/ARIA/Reference/Attributes/aria-current . 이전 이력 보존.
