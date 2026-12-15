# C0118 — 시설관리 보고 편집기 하단 버튼 정렬

2026-12-16 02:03 KST | 기준 315f698a7b59ec4061d614234ada190943967ef3. 사용자 화면에서 취소/등록 높이 및 수직 정렬 불일치 확인. 원인 public/style.css 공통 .primary의 margin-top:10px, padding:15px 18px와 일반 button의 padding:12px 18px 차이. 시설관리 보고 편집기의 .facility-compose-form > .work-actions > button만 공통 margin:0, width:80px, min-height:44px, padding:10px 14px, flex 중앙 정렬, font-size:14px, line-height:1.4, border-radius:9px으로 통일. 기존 색상, 등록/취소 기능, 다른 화면 버튼 유지. CSS 캐시 버전 갱신. PC 코드/DB/AWS 데이터 변경 없음. 웹 CI 및 실제 브라우저 검증 전. 이전 이력 보존.
