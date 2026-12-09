# C0080


## C0080 — 공통 로드뷰 전용 페이지 및 AWS 배포 구성
2026-12-10 KST | 기준 8ce7fab25aa796d0b98f546c7e58309ca397eac0. 사용자 카카오맵 활성화·첫 앱 무료 쿼터 화면 확인, JavaScript 키 발급 후 구현 요청. P0100/P0101/P0102 연계. public/roadview.html, CSS, JS 및 빈 config, 좌표는 URL fragment(lat/lon)로 전달해 초기 HTTP URL 로그에 포함되지 않음, 건물주/업무정보 미전송. 공식 SDK Roadview/RoadviewClient getNearestPanoId/초기 위치 재설정/촬영 지점 없음/timeout 안내. GitHub aws-site 환경 secret KAKAO_MAP_JS_KEY 배포 시 config에 주입, 공개 브라우저 키 특성 및 도메인 제한 유지. 키 원문 Git/로그 미포함. 연결된 GitHub 도구는 secret 쓰기·workflow dispatch 미지원, 사용자 또는 승인된 Codex/CLI에서 secret 설정 및 AWS website infrastructure workflow 실행 필요. 기본 로그인 CSP는 변경하지 않고 /roadview.html에 별도 CloudFront response headers policy 및 cache behavior 준비, 신규 정책 생성 권한과 실제 배포 필요, CSP 후보는 공식 최신 kakaocdn.net 포함. 웹 배포 assets allowlist 확장; AWS 배포 역할 신규 S3 key 권한 확인 필요. 실제 키/로드뷰/인프라 배포는 이번 작업 시점 미검증, PC 내장 별도 구현. 테스트 npm test 및 node --check, CI 확인 대기. 공식 https://apis.map.kakao.com/web/sample/basicRoadview/ ; https://devtalk.kakao.com/t/api-daumcdn-net/152465 ; https://developers.kakao.com/docs/ko/kakaomap/common . 이전 이력 보존.


## C0081 — 로드뷰 배포 테스트 보정
2026-12-10 02시대 KST | 기준 09d0e9d054271b0e3e6b473fa4ec8426fab4ea3e. C0080 웹 CI 48356071080 및 AWS website deploy 48356071321 verify 단계 실패: 기존 session route 테스트는 CacheBehaviors Fn::If true 첫 요소 /api/session/*를 예상했으나 /roadview.html이 첫 요소였음 (expected /api/session/* actual /roadview.html). 기존 /api/session/* 순서를 복구하고 로드뷰 경로를 뒤에 추가, 두 경로가 겹치지 않음. 새 테스트는 명시 경로로 검색. 로드뷰 좌표 fragment 변경 시 재로드하도록 hashchange 처리, 위도 범위 기존 PC 39.5에 맞춤. 코드 수정 테스트 재실행 대기. 기존 정책/계정 로그인 변경 없음. 실제 키/인프라/Windows 검증 대기. 이력 보존.
