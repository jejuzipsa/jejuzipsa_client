# C0061 — 백엔드 롤백 복구 및 운영 세션 검증

2026-12-09 13:58:44 UTC | 기준 f11f9ea (C0060), v0.1.21. C0049와 C0051~C0060의 기록 및 Git HEAD를 확인했다.

- C0051 운영 대시보드 정책 변경 중 CloudFormation 서비스 역할에 기존 Lambda 실행 역할의 iam:PutRolePolicy가 없어 Execution 업데이트와 롤백이 모두 403으로 실패했다. 해당 역할로 범위를 제한해 허용하고 ContinueUpdateRollback을 실행했다. 건너뛴 리소스 없이 UPDATE_ROLLBACK_COMPLETE 확인. C0059 경로 생성을 위해 기존 HTTP API의 routes POST 및 롤백용 경로별 DELETE를 허용했다.
- 최신 C0060 기준 [백엔드 GitHub Actions](https://github.com/jejuzipsa/jejuzipsa_client/actions/runs/48317232800) 성공. 백엔드 스택 UPDATE_COMPLETE, 세션 경로 4개 추가, 기존 리소스 물리 ID 모두 유지. Lambda IAM에 Free Tier, Budgets, Cost Explorer, CloudWatch 조회 권한을 확인했다. 실제 관리자 운영 API의 크레딧, 예산, 트래픽, 활동, 비용 결과가 모두 ok였다.
- 기존 웹 스택에 C0049 CSP 및 C0059 동일 출처 세션 경로를 적용했다. 변경 세트는 기존 Distribution과 Headers의 제자리 수정만 포함했다. UPDATE_COMPLETE 및 두 운영 호스트의 Cognito CSP, 세션 API no-store, 쿠키 없음 401과 Origin 누락 403을 확인했다.
- 가상 관리자·건물주로 실제 Cognito 비밀번호 및 TOTP 인증, CloudFront persist 및 보안 쿠키, Chrome에서 초기 복원·새로고침 복원 및 동일 세션의 토큰 갱신을 검증했다. 운영 API에서 건물주 전체 로그아웃 403, 관리자 미확인 호출 400, 개별 세션 종료 및 복원 401을 확인했다. 가상 사용자의 첫 브라우저 로그인 폼 자동화는 응답 대기 시간 초과로 완료되지 않아 재시도에서는 Cognito API로 인증한 뒤 실제 운영 브라우저 세션 복원을 검증했다.
- 전체 로그아웃 성공 경로는 운영의 공용 cutoff를 변경하지 않고 격리된 테스트 저장소에서 검증했다. 관리자와 일반 사용자의 이전 토큰 및 저장 세션 거부, 새 인증 허용을 확인했다. 테스트 사용자 및 관련 키를 제거했다. 기존 운영 계정, 데이터, 세션은 유지했다.
- Windows 체크아웃의 CRLF 때문에 인증 시작 테스트 3개가 실패해 테스트 입력의 줄바꿈을 정규화했다. npm.cmd test 46건 통과. AWS FREE 플랜 활성과 월 10 USD 예산 확인. 업무 DB 마이그레이션 없음. 로그 및 Git에 실계정 식별자나 인증정보 미기록.
