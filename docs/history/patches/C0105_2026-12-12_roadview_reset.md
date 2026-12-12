# C0105

## C0105 — 로드뷰 처음 위치 복원 및 재시도
2026-12-12T14:33:57.822+09:00 (KST) | 기준 96d43cccac1f1dd0107b9d51e21baa920f4ca786. 사용자 PC 화면에서 처음 위치 클릭 뒤 장시간 로딩. 기존 reset은 동일 좌표 getNearestPanoId 재호출 및 setPanoId 후 init/panoid_changed만 대기, 동일 pano에서 이벤트 미발생 가능(공식 문서 panoid_changed=ID 변경). 실제 SDK 이벤트/네트워크 정지 원인은 미확인. 최초 pano 및 pan/tilt/zoom 저장, 동일 pano는 setViewpoint 즉시 복원, 다른 pano는 기존 초기 ID 복귀 이벤트에서 시점 복원. 중복 위치 검색 제거, generation으로 만료 callback 무시, 18초 제한/실패 시 재시도 가능, 초기 실패 재로드. 기존 좌표/iframe sandbox/API 키/인증/업무자료 유지. tests/roadview-reset.test.mjs 가상 SDK 동일/다른 pano/timeout 회귀, 실제 SDK 및 PC 검증 전. 참고 https://apis.map.kakao.com/web/documentation/#Roadview , C0101/C0102. 이전 기록 보존.

2026-12-12T17:11:53.331+09:00 (KST) | 사용자 실제 PC에서 처음 위치 정상 확인. 해당 버튼의 사용 검증 완료, 전체 SDK 오류/타 기기/웹 별도 검증은 미실행. 코드 변경 없음.
