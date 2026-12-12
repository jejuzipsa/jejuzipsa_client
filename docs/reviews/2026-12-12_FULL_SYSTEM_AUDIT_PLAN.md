# 로컬·웹·AWS 통합 독립 점검 계획
2026-12-12T13:00:21.561+09:00 (KST) | 사용자 제안: PC Codex 전체 점검 후 ChatGPT 독립 교차 검증. 소스 기준 PC cbaad035694eda9bbf127d0664619329e7fd73a5 (P0132 alpha.83), web 65fe48d3411367b117556deee66c204bdd869a9b (C0104). PC Windows build 48926906144 success, web CI 48918427189 및 website deploy 48918427222 success 확인. 운영 데이터/실사용/속도 검증과 구분.
- 1차 읽기 중심 점검: 두 저장소 AGENTS/README/STATUS/CHANGELOG/설계·결정·이력 우선, 실제 로컬 HEAD와 dirty 상태 확인. 소스 수정·자동 패치·운영 AWS 변경·배포·실데이터 변경/전송 금지. 기존 미완성 기능과 결함 구분.
- 인증/권한, 보안·개인정보, 데이터 동기화/충돌/오류/복구, 회계·계약 정확성, 성능(Alpha83 PERF 및 UI/worker·중첩 집계), 지도·로드뷰, 일정/시설 보고/권한, DB 조회·인덱스·트랜잭션, 웹·PC UI 수명 및 메모리, 빌드/테스트/배포·비용, 유지보수 구조·중복·미사용 코드 점검. 실제 업무 원장 대신 별도 임시 가상 자료 테스트, 운영 AWS는 허용된 읽기만, 비밀/개인정보 로그 및 보고서 제외.
- 보고서: 기준 commit, 시간 KST, 환경/테스트 명령·결과, 발견별 심각도 P0~P3, 경로/라인/함수, 근거·재현, 확정/추정/미검증, 영향·수정 제안·회귀 테스트, 실제 측정값과 예상치 구분, 미검증 범위. 변경 없이 문서만 기록하고 두 저장소 참조, 사용자 승인 전 구현 금지. ChatGPT 후속 실제 코드와 보고서 대조 후 채택/보류/반려 및 순서 결정. 이번은 계획 문서만, 점검 자체 미실행.

PC 기준 계획: https://github.com/jejuzipsa/PropertyManagement_JejuZipsa/blob/main/docs/reviews/2026-12-12_FULL_SYSTEM_AUDIT_PLAN.md
