# 1차 Codex 감사 — ChatGPT 교차 검증
2026-12-12T13:30:21.001+09:00 (KST)
원문: https://github.com/jejuzipsa/PropertyManagement_JejuZipsa/blob/main/docs/reviews/2026-12-12_SYSTEM_AUDIT_006ed9a_e24bfa3.md (blob 96bcbaa1b339fd10e3f0623021c60b9dbceda158).
기준 PC 006ed9a1afe2e4aa98deed4be3e7ce8e81856ca2 / web e24bfa357f61c87f7f95e619a9e6ecf9bd5099fa. 실제 기준 SHA 소스 재조회.
- 01 채택: infrastructure/backend.json 120–150 삭제 보호, PITR 명시 없음. 운영 PITR disabled/백업 0은 Codex MCP 실측 보고이며 이 검토에서 독립 AWS 확인 미실행. 복원 절차/세션 폐기와 비용 검토 우선.
- 02 채택: backend/store.py 76,89–91,445–459 lease(unit_id,start), previous_id 인덱스 부재. 가상 2000호실 151.77→1.85ms 홈 SQL, 전체 summary 8.35→0.65초는 Codex 실측(후자 단회), 실제 파일 DB/화면 속도 보장 아님. 기존 파일 DB 대조 및 회귀 테스트 후 인덱스부터.
- 03 채택: store.py 487–515,679–701 charges→ensure_charges→generate_charges INSERT OR IGNORE 반복, UI 호출 구조 기존 확인. 조회와 쓰기 분리 단계적; 계약 변경/일 경계/과거·미래 기준일 정확성 먼저. 480 INSERT 시도는 480 실제 중복 기록이 아님.
- 04 채택: PC backend/aws_desktop_sync.py 158–175 두 순차 GET, 웹 backend/portal.cjs 510–532 각 건물 주소/요약 조회(8개 동시 묶음), public/app.js 797–814 전체 페이지 완료 후 표시. 이미 일부 주소/요약이 목록에 있으므로 필요한 필드/revision 재사용 설계, 서버 권한 재검증 유지. 배치/증분 조회 비용 절감은 측정.
- 05 채택: store.py 114,932–942 일반 SQLite 및 순차 파일 복사, 기존 LOCAL_VAULT 설계와 일치. 실제 ACL/BitLocker 상태 미확인, 전체 암호화 및 검증된 백업/복구 별도.
- 06 채택: infrastructure/website.json 189–204 기본 CachePolicyId 및 압축 명시 없음; 운영 no-store/Miss/무압축은 Codex 실측, 이 검토에서 네트워크 재시험 미실행. 콘텐츠 해시 기반 정적 자산만 캐시, 인증/업무 API no-store 유지, config 삽입 이후 해시.
- 07 채택: public/app.js 454–538 시설 전체 posts 단일 record, 350000바이트 제한; backend/portal.cjs 569–595 generic schema. 이미 C0104 후속, 게시물별 서버 검증 및 인증 actor, 이관 테스트 필요.
- 08 채택: portal.cjs 226–279 cookie 속성 적절, refresh 값 앱 수준 별도 암호화 없이 세션 항목에 저장. DynamoDB at-rest 보호와 구분, 복구 시 이전 세션 무효화/별도 경계. 실제 유출 확인 아님.
- 09 조건부 채택: Lambda 128MB/20초 소스 일치; Codex AWS 24h 평균/최대·메모리 보고. 실제 원인/경로별 p95 미확인, 128/256/512MB 비교 이후 결정. API/Lambda 평균 차이로 네트워크 지연 산출 금지.
- 10 채택하되 후순위: 대형 모듈 분리, 환경 일치, 의존성 전수 검토 후. 미사용 코드/누수 전체 입증 안 됨.
판정: 10개 방향 모두 타당, 다만 01/05/08은 데이터 복구·보호 설계 및 별도 승인, 02 저위험 첫 성능 패치 후보. 03/04/06 단계별 적용. 07은 계획된 시설 기능 완성과 연계, 09/10 계측 후. 서울 리전 이전 보류. Alpha83 PERF 표본 없음(이전 로그 44개만), 실제 사용자 로그 및 cold/warm 실측 필요. 테스트 결과와 AWS 지표는 Codex 보고서 인용이며 본 검토에서 독립 실행하지 않음. 정식 운영 승인 아님. 기존 개발 목표/시설/양방향 동기화/관리인 입출금 검토 대기함 유지, 운영 실자료 대량 전송 전 복구 및 권한 검증. 코드·DB·AWS·배포 변경 없음. 이전 기록 보존.
