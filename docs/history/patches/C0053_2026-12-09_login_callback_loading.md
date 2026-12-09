# C0053

## C0053 — Cognito 로그인 복귀 화면 개선 / v0.1.16
2026-12-09T22:16:52.029+09:00 (KST) | 기준 7b59e1241371be58e397eca9ec0a5195eb10ab49. 사용자 문의: 관리자 로그인 후 메인 로그인 화면이 잠시 나타난 뒤 이동하는 지연. 원인 소스 확인: OAuth PKCE callback이 현재 등록된 루트 주소로 돌아와 토큰 교환 및 /api/session 권한 확인 전 기본 로그인 화면이 먼저 표시됨. 초기 로그인 폼 hidden, 중립적인 연결/로그인 확인 화면을 기본 표시, 정상 첫 방문은 즉시 로그인 폼으로, callback 성공 시 권한 확인 완료 후 관리자 운영 화면 또는 일반 건물 화면으로 직접 전환, 실패 시 기존 폼과 오류 복원. AWS 운영 지표는 기존처럼 관리자 화면 표시 후 별도 조회. 기존 callback URL·인증·OTP·권한·AWS 설정 변경 없음. 실제 네트워크 지연 측정은 미수행, 이 변경은 화면 깜빡임 방지이며 인증 소요 시간 단축 보장 아님. 변경 public/app.js,index.html,style.css,package.json,tests/brand.test.mjs,tests/auth-loading.test.mjs,문서. mock callback 성공/실패 및 일반 진입 테스트 추가, CI/브라우저 확인 대기. 참고 C0046/C0049/C0051 및 실제 기존 소스. 롤백은 새 커밋, 기존 기록 보존.
