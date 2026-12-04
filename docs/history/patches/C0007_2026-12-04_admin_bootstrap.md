# C0007 초기 관리자 인증 및 목록
기준 b847acd6374f900c321cb93cb62b13f0f4a5d648
2026-12-04 KST | C0007 초기 관리자 단일 인증 및 전체 건물 목록. 기출문제 lib/admin-auth.js/api/admin-auth.js의 scrypt/Redis/세션 만료/로그인 제한 참조. 평문 비밀번호·해시·토큰 Git 제외, 독립 환경변수 및 별도 Redis. 초기 요청 임시 비밀번호 길이 예외는 로컬 해시 생성 도구만 허용. 사이트관리자/위탁관리자/건물주 역할 및 서버 인가 필터 분리, 현재 사이트 관리자만 실계정 구성 가능. 서버 가상 건물 3개 목록 및 상세 공유 디자인. 기존 공개 체험/CI 유지. 실자료 수신 503, 다른 계정 DB/계정 관리/MFA/감사 로그 미구현. Vercel 팀 403, 환경변수 설정/Redis 연결/배포 로그인 검증 대기. C0006 CI 47341302277 success 확인. 신규 테스트 추가.
검증: mock Redis 회귀 테스트(미설정/미인가/오입력/Origin/로그인/전체 목록/상세/로그아웃/암호교체/만료/시도 제한/저장소 실패), CI 대기. 실제 Redis Lua 및 Vercel 브라우저 검증 전. 롤백 새 복원 커밋, 비밀 및 기존 기록 보존.

## C0007 후속 설정 (2026-12-04 22:18 KST)
2026-12-04 22:18 KST | C0007 후속 설정: 사용자 Vercel 팀 접근 승인 후 jejuzipsa_client 프로젝트 확인. Production에 관리자 아이디, scrypt 해시(Sensitive), 정식 접속 origin(Encrypted) 환경변수 3종 등록 및 키/타입/환경만 재확인. 값 및 비밀번호는 Git 기록 제외. C0007 CI 47341953023 completed/success. Upstash 통합 설치 확인, 새 Redis 인스턴스 생성/프로젝트 연결은 현재 도구에서 지원되지 않아 사용자 대시보드 작업 필요. 기존 기출문제 Redis/자격 증명 재사용 금지, 무료 플랜 가능 여부 확인 후 생성(유료 변경은 사용자 승인 필요). Redis 연결 후 Production 재배포 및 실제 로그인/세션 검증 진행. 실고객 데이터 미연동.

## 개발용 Redis 공유 결정 (C0007 후속)
2026-12-04 22:24:58 KST | 사용자 결정: 개발 단계에는 기존 gichul-law-api Upstash Redis를 임시 공유, 실제 고객 정보 연동 전 독립 저장소로 분리. 이전 별도 저장소 강제 방침의 개발 전용 예외이며 키 접두사 jejuzipsa-client:v1: 유지, 기출문제 키 변경/삭제 금지. 공유 Redis 자격 증명 및 사용량은 분리되지 않음. 기존 프로젝트 KV_REST_API_URL/TOKEN Sensitive 등록 확인, 값 재조회 불가로 복사 미실행. Vercel Storage에서 기존 데이터베이스를 새 프로젝트 Production에 추가 연결할 필요. 연결 후 재배포 및 관리자 로그인 검증. 고객 자료 전송 API 503 유지.

## Redis 연결 및 재배포 확인
2026-12-04 22:36:42 KST | C0007 후속: 사용자 기존 Redis Production 연결 완료. KV_REST_API_URL/TOKEN 포함 KV 5종 및 JZ 3종 키/타입/환경 확인(비밀값 미조회/미기록). 기존 생성 scrypt 검증값과 지정 임시 비밀번호 일치 로컬 검증. 공유 Redis CI 47343582849 success. 운영 재배포 dpl_769g1yT5T1DFm6adeZzSNpYorS6A READY, 대상 커밋 722b3b6ba9cf4471b8ef6605245991975d8831c7, 정식 도메인 alias 성공. 실행 환경 DNS 제한으로 실제 HTTPS 로그인/Redis 통신 검증 전. 사용자 브라우저에서 로그인 테스트 필요. 실고객 데이터 및 MFA 미연동, 독립 Redis 전환 예정.
