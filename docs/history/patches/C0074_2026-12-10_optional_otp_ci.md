# C0074


## C0074 — 선택 OTP 정책 CI 정정
2026-12-10 KST | 기준 d717759fdea473b97da7194e311f289e2215722f. C0072 AWS run 48335923374 test 실패, 배포 미실행. 로그: tests/direct-login.test.mjs:24 AssertionError 'OPTIONAL' !== 'ON'. 이전 강제 OTP 단정 테스트를 사용자 최신 정책 OPTIONAL로 정정, TOTP 활성 여부 테스트 유지. 관련 인증 테스트 파일 변경도 AWS backend workflow 트리거에 포함하여 재실행. C0073 SMS 설계 기록 유지, SMS 활성화 없음. 이번 신규 CI/배포 결과 미확인, 실계정 검증 미실행. 이전 기록 보존.
