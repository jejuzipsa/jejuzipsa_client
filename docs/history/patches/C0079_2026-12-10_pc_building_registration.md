# C0079


## C0079 — 실제 PC 건물 등록 및 웹 요약 연결
2026-12-10 KST | 기준 5b971063f958dde4b6a3f05efa0897cc8eaa9ca2. 사용자 최신 요청: 지도 승인 대기 중 AWS 실제 업무 연동 우선, 서울 이전 보류. 기존 인증 PUT record API의 예약 kind portal-registration으로 로컬에서 생성한 pc-UUID 건물 등록, 메인관리자 단일 소속 회사에서만 허용, 회사 ID는 서버 프로필에서 결정, 조건부 insertOnce 및 동일 등록 재시도, 다른 소유/이름 충돌 거부. 기존 AWS Lambda/DynamoDB 권한 및 API route 재사용, 신규 인프라 없음. 등록과 요약 PUT은 별개이며 실패 시 동일 ID로 재시도. 기존 portal-summary 조회와 권한 유지, 등록 건물 목록의 호실/공실/미납은 해당 요약에서 산출, 미배정 하위 사용자에는 표시 안 됨. 이름 변경/복수 회사 선택/기존 서버 건물 연결/웹 완료·자동 동기화 별도 후속. 테스트: node --test tests/aws-backend.test.mjs 추가, 이 세션 미실행; CI 및 AWS 배포 검증 대기. 실제 운영 데이터 업로드 없음. 참고 P0094/C0078, C0033/C0067 및 기존 AWS store.write/insertOnce. 이력 보존.
