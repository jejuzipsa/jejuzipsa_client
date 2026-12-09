# C0046 — 시드니 백엔드 실제 구축 및 CloudFront 연결 설정

2026-12-09T11:03:11.124Z (UTC) | 웹 PR #2 기준 f06d9c8031a422ce22306fee81f8c66621e24260. 기존 C0044/C0045 기록과 P0084 PR #1을 대조했다. AWS MCP STS 성공, 로컬 AWS CLI NoCredentials, GitHub CLI HTTP 401. GitHub 연결로 PR을 조회하고, 공개 웹 저장소는 Git의 OpenSSL 백엔드로 체크아웃했다. 서울 API 조회는 조직 SCP 명시 거부였고 C0044에서 지정한 시드니에서 기존 스택과 리소스를 확인했다.

- C0044 원격 소스의 템플릿 및 Lambda 코드로 시드니 `jejuzipsa-backend` CloudFormation 변경 세트를 만들었다. 추가 17개, 기존 자원 교체 없음. 실제 CREATE_COMPLETE 확인. Cognito 도메인 접두사는 지정했다. 값은 CloudFormation의 배포 파라미터에서 관리한다.
- 기존 `jejuzipsa-website` 스택의 응답 헤더 정책만 제자리 수정했다. CloudFront HTTPS 200, API와 Cognito를 허용하는 실제 CSP 헤더, /api/session 무인증 401, 포털 PKCE 로그인 페이지 200 확인.
- `npm.cmd test` 24건 통과, `node scripts/build-backend.mjs` 성공. 로컬 P0084 전송 가상 테스트 2건 통과, PR #1 병합 커밋 4467791ff90d7dae261bc44ade338790ff3c0b8e. Cognito 풀 사용자 0명 확인. 운영 관리자 ID와 MFA 등록 후 실제 로그인·동기화를 검증한다.
- AWS FREE 플랜 ACTIVE와 기존 월 USD 10 Budget을 확인했다. OIDC 공급자는 기존 GitHub 공급자를 쓴다. 백엔드용 두 IAM 역할 및 GitHub `aws-backend` 환경, 사이트의 `AWS_BACKEND_CONFIG`, 웹 PR #2 병합과 Actions 배포 검증은 대기 중이다. 웹 병합 시 운영 배포가 실행되므로 GitHub 설정과 함께 진행한다.

웹 연결 설정을 되돌릴 때는 사이트 스택의 두 Portal 파라미터를 빈 값으로 복원한다. 사이트 리소스와 기존 인증서에는 교체가 없었다. 새 백엔드 스택에 고객 데이터를 사용하지 않았다.

2026-12-09T11:03:47Z (UTC) | 배포된 Lambda를 가상 요청으로 호출해 실제 DynamoDB 트랜잭션을 확인했다. PUT·GET·동일 요청 재시도는 200·리비전 1, 오래된 리비전 요청은 409였으며 일정 시간 09:30이 유지됐다. 가상 데이터 삭제에서 미처리 항목 0건. P0084 모듈은 실제 HTTP API의 잘못된 토큰에 대한 401을 확인했다. 실제 사용자 로그인과 인증된 로컬 송수신은 대기 중이다.

2026-12-09 11:06:20 UTC | 운영 초기 관리자 Cognito 이메일 초대 요청 성공, FORCE_CHANGE_PASSWORD 확인. DynamoDB에 활성 site_admin 역할을 등록했다. 관리자 주소는 기록에서 제외했다. 초대 수신, 임시 비밀번호 변경, TOTP 등록 및 로그인 완료 여부는 확인 대기다.

2026-12-09 11:10:11 UTC | 사용자 완료 응답 후 Cognito AdminGetUser에서 CONFIRMED 및 활성 상태 확인. 관리자 ID로 배포 Lambda를 직접 호출해 200 및 site_admin 권한 확인. 사용자 풀은 TOTP 필수이며 사용자별 MFA 목록에는 등록 요인이 표시되지 않았다. 로그인 이벤트 조회는 현재 풀의 부가 기능 미사용으로 확인할 수 없었다. 직접 Lambda 호출은 브라우저 토큰 검증을 포함하지 않는다. 이 세션의 AWS CLI NoCredentials와 GitHub CLI 인증 실패는 재확인했다.

2026-12-09 11:57:56 UTC | 현재 문서에서 AWS 계정 식별자를 제거했다. 기존 Git 이력은 개발 지침에 따라 보존했다. 사이트 인프라 워크플로에 두 포털 파라미터의 기존 값 재사용을 명시했고 PR CI 성공과 main 병합 가능 상태를 확인했다. 기존 GitHub OIDC 공급자를 재사용할 두 IAM 역할을 만들고 CloudFormation 실행 역할의 변경 세트 사전 점검을 통과했다. 기존 aws-site는 main만 허용한다. 새 aws-backend 환경에 main 규칙을 확인하기 전까지 배포 역할의 연동을 비활성화했다. CLI 기기 인증 승인 뒤 환경 변수·시크릿 구성, 웹 병합 및 실제 인증 검증을 계속한다.

2026-12-09 12:14:10 UTC | 운영 배포 완료. PR #2 병합, GitHub aws-backend 환경 main 전용, 백엔드 OIDC 및 배포 시크릿/변수 설정, aws-site 포털 환경 변수 구성. [프런트엔드 배포](https://github.com/jejuzipsa/jejuzipsa_client/actions/runs/48298101280) 성공 및 두 도메인의 로그인 설정과 CSP 확인. [백엔드 배포](https://github.com/jejuzipsa/jejuzipsa_client/actions/runs/48298485115) 재시도 성공, AWS UPDATE_COMPLETE 및 무인증 API 401 확인. 첫 배포는 CloudFormation GetTemplateSummary 권한 누락으로 실패했고 기존 백엔드 스택에만 해당 권한을 부여했다. 가상 Cognito 계정의 SRP와 TOTP를 사용해 Python 전송 모듈에서 세션 200, PUT/GET, 중복 요청, 409 및 404 권한 격리를 확인했다. 가상 계정과 데이터는 삭제했다. 운영 관리자 본인의 브라우저 로그인 결과는 사용자 확인 대기다.

향후 ChatGPT의 GitHub 연결에서 코드 변경 PR을 만들고 CI 확인 후 main에 병합하면, public 변경은 사이트 배포, backend 및 해당 CloudFormation 템플릿 변경은 백엔드 배포를 시작한다. 일반 코드 배포에는 로컬 CLI 또는 장기 AWS 키가 필요하지 않다. 기존 배포 권한은 현재 AWS 리소스의 제자리 업데이트에 한정한다. 새 리소스의 추가나 교체에는 별도 인프라 변경이 필요하다.
