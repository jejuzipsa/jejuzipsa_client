# 보안 설계
참조: jejuzipsa/gichul-quiz lib/admin-auth.js, lib/admin-mfa.js, api/admin-auth.js, api/admin-mfa.js, admin/README.md 및 인증 테스트. 단일 관리자용 구현을 참고하되 기존 비밀번호/해시/환경변수 값/암호 키 복사 금지.
현재 구현: scrypt (N=131072,r=8,p=1, salt 16바이트), AES-256-GCM 및 컨텍스트 AAD, 난수 세션 토큰 SHA256 digest, HMAC 복구 코드 digest, TOTP 계산·검증 기본 함수, 건물 접근 권한 기본 함수. 단위 테스트. 실제 세션 및 MFA 연동 아님.
예정: 계정별 비밀번호, 공유 DB 세션, 관리자 MFA 필수, 사용자 MFA 정책, OTP step 원자적 소비 및 복구 코드 일회용, HttpOnly Secure SameSite 쿠키, CSRF 방어, IP/계정별 로그인 시도 제한, 로그아웃·권한 취소·비밀번호 변경 시 세션 폐기, 감사 로그(비밀정보 제외). API 서버 측 매 요청 membership 확인. 미인가 접근 거부.
현재 로그인·건물 조회·로그아웃·스냅샷 API 모두 503. 브라우저의 공개 샘플은 실제 인증이 아님. 고객 자료와 키는 공개 정적 디렉터리 또는 Git에 절대 저장하지 않음. noindex는 접근 제어가 아님.

## C0007 / v0.1.6
2026-12-04 KST | C0007 초기 관리자 단일 인증 및 전체 건물 목록. 기출문제 lib/admin-auth.js/api/admin-auth.js의 scrypt/Redis/세션 만료/로그인 제한 참조. 평문 비밀번호·해시·토큰 Git 제외, 독립 환경변수 및 별도 Redis. 초기 요청 임시 비밀번호 길이 예외는 로컬 해시 생성 도구만 허용. 사이트관리자/위탁관리자/건물주 역할 및 서버 인가 필터 분리, 현재 사이트 관리자만 실계정 구성 가능. 서버 가상 건물 3개 목록 및 상세 공유 디자인. 기존 공개 체험/CI 유지. 실자료 수신 503, 다른 계정 DB/계정 관리/MFA/감사 로그 미구현. Vercel 팀 403, 환경변수 설정/Redis 연결/배포 로그인 검증 대기. C0006 CI 47341302277 success 확인. 신규 테스트 추가.
설정: docs/ADMIN_SETUP.md 참조.

## 개발용 Redis 공유 결정 (C0007 후속)
2026-12-04 22:24:58 KST | 사용자 결정: 개발 단계에는 기존 gichul-law-api Upstash Redis를 임시 공유, 실제 고객 정보 연동 전 독립 저장소로 분리. 이전 별도 저장소 강제 방침의 개발 전용 예외이며 키 접두사 jejuzipsa-client:v1: 유지, 기출문제 키 변경/삭제 금지. 공유 Redis 자격 증명 및 사용량은 분리되지 않음. 기존 프로젝트 KV_REST_API_URL/TOKEN Sensitive 등록 확인, 값 재조회 불가로 복사 미실행. Vercel Storage에서 기존 데이터베이스를 새 프로젝트 Production에 추가 연결할 필요. 연결 후 재배포 및 관리자 로그인 검증. 고객 자료 전송 API 503 유지.
