# C0109

## C0109 — 웹 달력 화살표 재수정 / 음각 제거
2026-12-12T21:14:45.946+09:00 (KST) | 기준 084138c8d4a4bd3ecac4c279531ba3ecd374a138. C0108 CI 48972724000 및 배포 48972723948 success 확인했으나 사용자 스크린샷에 회색 빈 버튼 재현. CSS 미적용/캐시 또는 실제 렌더링 문제 추정, 원인은 확정하지 않음. CSS pseudo-element 대신 실제 inline SVG path(명시 크기/stroke/currentColor)로 전환, 동적 전체/시설 달력과 기존 청소 달력 이전/다음 공통. 기본 투명, hover/active 화살표 색만 #64748b→#334155, 음각/배경/그림자 제거, focus/ARIA 유지. JS/CSS 캐시 버전 갱신, S3 HTML/JS/CSS no-cache must-revalidate 및 배포 HTTPS 실제 참조 asset URL 바이트 대조 추가. 다른 UI/DB/권한/백엔드 변경 없음. 테스트 DOM mock SVG/path/ARIA 및 정적 hover 검사 추가; npm test/배포/실브라우저 검증 전. 기존 기록 보존.
