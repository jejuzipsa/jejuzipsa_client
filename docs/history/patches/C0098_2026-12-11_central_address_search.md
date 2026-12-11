# C0098

## C0098 — 중앙 주소 검색 API
2026-12-11T11:38:49.682Z UTC (KST UTC+9) | 기준 336757d9e1029dfe032ad377f672717d1ac7a0be. 사용자 PC 주소 검색 승인키 입력창 제거 요청 승인. 기존 Lambda 및 JUSO_SEARCH_KEY 재사용, JWT POST /api/address/search 신규 route, 활성 company_admin 권한/폐기 검사 후 keyword/page만 검증(2~150자, 1~1000쪽), Juso POST 검색 10건/쪽, 공개 주소/우편번호/건물관리번호 등 허용 필드만 반환, no-store, 공급사 오류/키 미설정 구분, redirect 차단/timeout/응답 제한. 검색어/상세주소/키 원문 저장 및 로그 추가 없음. 기존 stage throttle 유지, 새로운 DB/키/서비스 역할 없음. PC에서 명시 검색어만 전달하고 상세주소는 로컬 유지. 기존 주소 좌표 resolver 및 웹 지도/로그인 유지. CloudFormation 새 route 추가이므로 배포 권한 및 운영 응답 미검증. tests/aws-backend.test.mjs 권한/검증/페이지/응답/비밀 미노출 가상 테스트 추가, workflow 무인증 401 smoke 추가. 참조 https://business.juso.go.kr/jsp/JspApiExperience 및 C0095. 기존 이력 보존.
