# C0044 — AWS 인증·데이터·동기화 기반

2026-12-09T10:00:55.106Z (UTC) | 웹 기준 8c18633 (C0043), 로컬 기준 b4e8ffbe (P0083).

## 작업 및 검증

- Cognito Lite 관리자 초대, TOTP 및 Authorization Code + PKCE, API Gateway JWT 검증, Lambda, DynamoDB, 14일 로그 보존을 시드니 CloudFormation 템플릿에 정의했다. 사이트 관리자, 위탁관리자, 건물주 권한은 Cognito sub에 연결된 DynamoDB 멤버십과 건물 정보를 매 요청에서 평가한다.
- 기존 로그인 진입점에서 AWS 설정이 있을 때 Cognito 로그인으로 이동한다. 배포 설정이 비어 있으면 기존 경로를 사용한다. AWS 설정을 공개 정적 산출물에 넣는 경우에도 토큰·시크릿·계정번호를 포함하지 않는다.
- PC 클라이언트가 자료 유형별로 읽고 쓸 수 있는 버전 기반 API를 정의했다. 조건부 거래로 재시도 중복 및 충돌을 처리한다. 사용자 지정 데이터 유형을 추가할 수 있으며 현재 달력 조회 계약의 날짜, 시간, 상태 필드를 보존한다.
- `node --check`, 백엔드 템플릿 생성, `npm test` 24건을 로컬에서 확인했다. 실제 AWS 배포, 로그인 및 브라우저 흐름은 미확인이다.
- AWS MCP 미연결, AWS CLI `NoCredentials`, 이 실행 계정의 GitHub CLI 인증 실패를 확인했다. GitHub 연결로 소스와 PR을 기록한다. 기존 Vercel 및 라이브 인프라의 롤백이 필요한 변경은 없음.

## 배포 및 검증 순서

1. AWS 자격 증명 복구 후 Sydney에 `jejuzipsa-backend`의 CloudFormation 서비스 역할과 GitHub OIDC 역할을 설정한다. OIDC는 이 저장소의 `aws-backend` 환경에 한정한다. GitHub 환경에 main 전용 브랜치 규칙, `AWS_BACKEND_DEPLOY_ROLE_ARN` 및 `AWS_BACKEND_SERVICE_ROLE_ARN` Secrets, `AWS_BACKEND_LOGIN_PREFIX` Variable을 설정한다. CloudFormation 실행 역할은 이 스택 자원과 Lambda 실행 역할에 한정한다.
2. 배포 후 Cognito에 테스트 계정을 초대하고 DynamoDB에 Cognito sub를 SK로 하는 `ACCOUNT` 아이템을 저장한다. 문자열 `data`는 JSON으로 `active`, `role`, 필요한 `companyIds` 또는 `buildingIds`를 지정한다. `BUILDING` 아이템의 SK는 건물 ID이며 `data`는 `id`, `company_id`, `building_name`, `updated_at`을 포함한다. 가상 계정·건물로 인증과 권한 격리를 검사한다.
3. 홈페이지 스택의 `PortalApiOrigin`과 `PortalLoginOrigin`에 백엔드 출력값을 설정한다. 향후 홈페이지 변경 세트가 이 두 값도 유지하는지 확인한다. 그 후 `aws-site` 환경에서 `AWS_BACKEND_CONFIG` Variable에 `apiOrigin`, `loginOrigin`, `clientId`를 등록하고 홈페이지를 재배포한다.
4. 데스크톱 테스트는 동일 리비전의 중복 PUT, 충돌 응답, GET, 캘린더 시간이 있는 가상 데이터의 표시를 검증한다. 자료 투영과 배포 전 운영 검증은 요구 단계에 맞춰 진행한다.
5. 사이트 전환 롤백은 `AWS_BACKEND_CONFIG` 제거 후 사이트 재배포와 기존 스택 파라미터 복원이다. DynamoDB와 Cognito는 스택에서 보존 정책을 사용한다.

2026-12-09T10:15:46.485Z (UTC) | [웹 PR CI 48279038027](https://github.com/jejuzipsa/jejuzipsa_client/actions/runs/48279038027) 성공. 기본 브랜치 병합과 운영 배포는 AWS 및 GitHub 백엔드 환경 구성 확인 뒤 진행한다. [로컬 PC 전송 모듈 PR](https://github.com/jejuzipsa/PropertyManagement_JejuZipsa/pull/1)에 P0084를 기록했다.
