# 초기 관리자 설정 (C0007)
실서비스 이전 개발용 단일 사이트 관리자만 로그인 가능. 실제 자료 전송 API는 503 유지. 사이트 관리자 / 위탁관리자 / 건물주 역할을 분리했으나 후자의 계정 생성 및 DB 연결은 이후 단계. 실제 데이터 대신 서버 측 가상 건물 3개. 공개 체험 화면은 별도.
1. 별도 Redis 저장소 연결(기출문제 사이트와 실제 Redis 자격 증명 공유 금지). Upstash Redis REST URL 및 token을 Vercel Production Sensitive 환경변수로 등록.
2. 저장소를 로컬로 내려받아 Node 22에서 npm run setup:admin 실행. 요청한 임시 비밀번호를 숨김 입력하면 scrypt 해시 생성. 출력 해시를 JZ_ADMIN_PASSWORD_HASH에 Sensitive로 등록. 평문/해시/토큰을 Git에 커밋하지 않는다. 기존 일반 해싱 최소 12자 유지; 초기 임시 생성 도구만 최소 8자 허용.
3. JZ_ADMIN_USERNAME에 지정 관리자 아이디, JZ_PORTAL_ORIGIN에 실제 정식 https 접속 origin (경로/끝 슬래시 제외). UPSTASH_REDIS_REST_URL, UPSTASH_REDIS_REST_TOKEN 등록. 재배포 후 로그인.
4. 세션은 Redis에 토큰 SHA256 digest 키 및 계정 버전, 절대 만료만 저장, HttpOnly Secure SameSite Strict 쿠키. 요청 시 10분 만료 갱신, 최대 24시간, 로그아웃 서버 삭제, 비밀번호 변경 시 기존 세션 무효. IP 10회/전체 60회 15분 제한(임시 공유 저장소 방식으로 서비스 거부 가능성; 운영 전 정책 보강). 로그인/로그아웃 Origin 검사.
5. 사용자가 대화에 공개한 짧은 임시 비밀번호는 실서비스 전 긴 신규 비밀번호로 교체하고 관리자 MFA 추가 필수. 별도 저장소 구축, 실제 데이터, 계정 관리, 감사 이력, 실서비스 보안 테스트는 아직 진행 전.
Vercel 팀 접근 403으로 원격 환경변수 등록 및 실제 로그인 확인 미완료. 사용자 승인 필요. 로컬 HTTP 개발 서버는 보안 쿠키와 정식 HTTPS origin 요구로 인증 테스트 전용이 아니며 실제 검증은 HTTPS 배포 또는 별도 테스트 환경에서 진행.

## C0007 후속 설정 (2026-12-04 22:18 KST)
2026-12-04 22:18 KST | C0007 후속 설정: 사용자 Vercel 팀 접근 승인 후 jejuzipsa_client 프로젝트 확인. Production에 관리자 아이디, scrypt 해시(Sensitive), 정식 접속 origin(Encrypted) 환경변수 3종 등록 및 키/타입/환경만 재확인. 값 및 비밀번호는 Git 기록 제외. C0007 CI 47341953023 completed/success. Upstash 통합 설치 확인, 새 Redis 인스턴스 생성/프로젝트 연결은 현재 도구에서 지원되지 않아 사용자 대시보드 작업 필요. 기존 기출문제 Redis/자격 증명 재사용 금지, 무료 플랜 가능 여부 확인 후 생성(유료 변경은 사용자 승인 필요). Redis 연결 후 Production 재배포 및 실제 로그인/세션 검증 진행. 실고객 데이터 미연동.

## 개발용 Redis 공유 결정 (C0007 후속)
2026-12-04 22:24:58 KST | 사용자 결정: 개발 단계에는 기존 gichul-law-api Upstash Redis를 임시 공유, 실제 고객 정보 연동 전 독립 저장소로 분리. 이전 별도 저장소 강제 방침의 개발 전용 예외이며 키 접두사 jejuzipsa-client:v1: 유지, 기출문제 키 변경/삭제 금지. 공유 Redis 자격 증명 및 사용량은 분리되지 않음. 기존 프로젝트 KV_REST_API_URL/TOKEN Sensitive 등록 확인, 값 재조회 불가로 복사 미실행. Vercel Storage에서 기존 데이터베이스를 새 프로젝트 Production에 추가 연결할 필요. 연결 후 재배포 및 관리자 로그인 검증. 고객 자료 전송 API 503 유지.

## Redis 연결 및 재배포 확인
2026-12-04 22:36:42 KST | C0007 후속: 사용자 기존 Redis Production 연결 완료. KV_REST_API_URL/TOKEN 포함 KV 5종 및 JZ 3종 키/타입/환경 확인(비밀값 미조회/미기록). 기존 생성 scrypt 검증값과 지정 임시 비밀번호 일치 로컬 검증. 공유 Redis CI 47343582849 success. 운영 재배포 dpl_769g1yT5T1DFm6adeZzSNpYorS6A READY, 대상 커밋 722b3b6ba9cf4471b8ef6605245991975d8831c7, 정식 도메인 alias 성공. 실행 환경 DNS 제한으로 실제 HTTPS 로그인/Redis 통신 검증 전. 사용자 브라우저에서 로그인 테스트 필요. 실고객 데이터 및 MFA 미연동, 독립 Redis 전환 예정.
