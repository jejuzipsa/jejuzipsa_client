# 보안 설계
참조: jejuzipsa/gichul-quiz lib/admin-auth.js, lib/admin-mfa.js, api/admin-auth.js, api/admin-mfa.js, admin/README.md 및 인증 테스트. 단일 관리자용 구현을 참고하되 기존 비밀번호/해시/환경변수 값/암호 키 복사 금지.
현재 구현: scrypt (N=131072,r=8,p=1, salt 16바이트), AES-256-GCM 및 컨텍스트 AAD, 난수 세션 토큰 SHA256 digest, HMAC 복구 코드 digest, TOTP 계산·검증 기본 함수, 건물 접근 권한 기본 함수. 단위 테스트. 실제 세션 및 MFA 연동 아님.
예정: 계정별 비밀번호, 공유 DB 세션, 관리자 MFA 필수, 사용자 MFA 정책, OTP step 원자적 소비 및 복구 코드 일회용, HttpOnly Secure SameSite 쿠키, CSRF 방어, IP/계정별 로그인 시도 제한, 로그아웃·권한 취소·비밀번호 변경 시 세션 폐기, 감사 로그(비밀정보 제외). API 서버 측 매 요청 membership 확인. 미인가 접근 거부.
현재 로그인·건물 조회·로그아웃·스냅샷 API 모두 503. 브라우저의 공개 샘플은 실제 인증이 아님. 고객 자료와 키는 공개 정적 디렉터리 또는 Git에 절대 저장하지 않음. noindex는 접근 제어가 아님.
