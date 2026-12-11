# C0094 — 개별 물건 위치 보기


## C0094 — 개별 물건 전체 현황 지도·로드뷰 / 0.1.34
2026-12-11 14:38 KST 이후 | 기준 c5221b633ea89354e6d5161369f1e633fddc28fa. 사용자 승인: 해당 물건 전체 현황 하단에 지도 → 로드뷰만 세로 배치, 기존 수납 지표·그래프·전체 목록 지도·다른 탭 유지. 목록의 권한 확인된 공식 좌표와 상세 응답 ID 일치 시 한 핀만 초기 맞춤, 좌표 없음/범위 외는 안내(임의 위치 금지). EPSG:5179 역투영 GRS80→WGS84, 독립 PROJ 5점 테스트, 좌표만 로드뷰 URL fragment 전달. 로드뷰 SDK는 iframe sandbox allow-scripts(allow-same-origin 없음), 메시지는 source 및 null origin 검사와 상태만, 로그인/토큰/업무 데이터 접근 차단; 메인 CSP 및 DENY 유지. 로드뷰 전용 경로 헤더 SAMEORIGIN/frame-ancestors self 변경안, 기존 인프라 수동 workflow 승인 필요. 차단/SDK 실패 시 새 창 fallback, noopener noreferrer, 기존 독립 로드뷰 유지. 탭/물건/로그아웃/회원/운영/내 정보 전환 시 프레임/리스너/타이머 해제. 백엔드 및 DB/PC 코드·주소키 변경 없음. 0.1.33은 C0093 별도 검증 브랜치(미배포)로 보존, 이번 0.1.34; 로그인 변경 미포함. 참고 https://apis.map.kakao.com/web/sample/basicRoadview/ ; https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/iframe ; https://epsg.io/5179 . CI 및 웹 배포/실브라우저 카카오 sandbox 호환 검증 필요. 실제 좌표 승인 및 주소 동기화 미검증. 과거 이력 보존.
