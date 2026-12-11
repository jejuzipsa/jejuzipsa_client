# C0103

## C0103 — 메인관리자 전체 현황 인라인 일정 / 0.1.35
2026-12-11T13:10:35.828Z UTC (KST UTC+9) | 기준 fa26cae8dce8054e4fe840c668428866b3ad6cc5. 사용자 확정: 메인관리자 기능부터 개발 후 건물주·부관리자 표시 범위 추후 결정, 전체 현황 달력 추가. PC 설계 docs/design/UNIFIED_WORK_CALENDAR_PROPOSAL_2026-12-11.md (ea02d553) 주간 한 줄/전체 월간 인라인 확장, 별도 팝업 금지, 날짜 클릭 추가. 웹 개별 건물 전체 현황 지표 아래·그래프 위, 현재 주 기본, 이전/다음·오늘·월간 전환·일정 추가/상세/더보기 인라인, 종일/선택 시간·분류·메모·상태, 기존 청소 원본 읽기 및 해당 탭 이동. 직접 일정은 기존 JWT 권한 검증 건물별 GET/PUT records/work-calendar 별도 레코드에 revision+requestId 저장, 기존 portal-summary 덮어쓰기 없음. 최대 300개/제목100/메모500 초기 UI 제한, 충돌 및 불확실 저장 결과 재조회, 로컬 브라우저 저장 없음. company_admin 및 권한 목록 일치한 AWS 건물 화면만 새 UI, 기존 owner/sub_admin 서버 raw record 거부 유지, site_admin 기존 서버 권한 변경 없음. 계약 시작/만료 실제 원본은 현재 웹 summary 미포함으로 자동 일정 미구현, 전체 건물 통합 필터/PC 동기화/반복/알림/별도 서버 스키마 검증은 다음 단계. 일반 record API 기존 권한/크기/revision 검증 재사용, 클라이언트 일정 형식 검증 추가; backend/CloudFormation/DB schema/PC 코드 변경 없음. tests/work-calendar.test.mjs 및 aws-backend.test.mjs 가상 자료 회귀. 기존 모바일 로드뷰 성공 fa26cae8 유지. 실제 CI/배포/계정 저장 검증 전. 이전 이력 보존.

### C0103 검증 보완
2026-12-11T13:11:56.045Z UTC (KST UTC+9) | 최초 CI 48789452655 실패: tests/brand.test.mjs 3개 기존 0.1.34 버전 문자열 고정 검사. 신규 일정 테스트 실패는 로그에서 확인되지 않음. 기존 브랜드/로그인/비밀번호 보호 검증 유지하고 예상 버전만 0.1.35로 갱신. 최초 website 48789452589/backend 48789452629 배포 실패(공통 테스트 차단). backend 소스/인프라 변경 없음. 후속 CI/배포 및 실제 업무 저장 검증 대기.

2026-12-11T13:12:23.250Z UTC | C0103 보완: 날짜 숫자 외 셀 빈 공간 클릭도 인라인 등록 지원, 조회 완료 전 새 일정 입력 차단. public 변경으로 정상 website deploy workflow 재트리거. 기존 브랜드 테스트 갱신 25bfc44e 유지. 브라우저 실사용 미검증.
