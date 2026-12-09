# C0080 테스트 실패


## C0081 — 로드뷰 배포 테스트 보정
2026-12-10 02시대 KST | 기준 09d0e9d054271b0e3e6b473fa4ec8426fab4ea3e. C0080 웹 CI 48356071080 및 AWS website deploy 48356071321 verify 단계 실패: 기존 session route 테스트는 CacheBehaviors Fn::If true 첫 요소 /api/session/*를 예상했으나 /roadview.html이 첫 요소였음 (expected /api/session/* actual /roadview.html). 기존 /api/session/* 순서를 복구하고 로드뷰 경로를 뒤에 추가, 두 경로가 겹치지 않음. 새 테스트는 명시 경로로 검색. 로드뷰 좌표 fragment 변경 시 재로드하도록 hashchange 처리, 위도 범위 기존 PC 39.5에 맞춤. 코드 수정 테스트 재실행 대기. 기존 정책/계정 로그인 변경 없음. 실제 키/인프라/Windows 검증 대기. 이력 보존.
