# C0023


## C0023 — AWS MCP 실조회 검증 및 비용 통제 준비
2026-12-08 22:56:17 KST | 기준 529681aaddbbd7cd2a07d5cf9e3af2a1ff23d53e. 사용자 제공 Codex 조회 결과(22:47 KST)에서 AWS MCP 직접 API 호출 성공, CLI는 설치 확인만. AccountFullAccessRole 임시 인증, 기본 ap-southeast-2. FREE/ACTIVE, 잔여 크레딧 100 USD, 만료 예정 2027-06-08 21:42 KST, 12월 1~8일 계정 Cost Explorer 잠정 0 USD. 시드니 Lambda/DynamoDB/EC2/RDS/API Gateway/CloudFormation/CloudWatch 로그/Amplify 각 0, 계정 S3 범용 버킷 0, 글로벌 CloudFront 0. Resource Explorer 인덱스 없음으로 전체 리소스 및 프로젝트 귀속 비용 미검증. 다음: 무료 플랜 유지, AWS Budgets 지원 및 기존 예산 읽기 전용 확인, 월 10 USD 목표 실제 1/5/8/10 및 예상 10 USD 알림, 크레딧 제외 사용 비용 기준 검토, 비용/자동 중단/IAM/OIDC 제한 확인. AWS Budgets 알림 지연 가능, 강제 차단 아님; Spend Limit 유료 플랜 전용. 예산/리소스 생성 및 권한 변경은 아직 승인/실행 없음. 고급 기능 활성화/유료 전환/실고객 데이터 금지. 계정 식별자 및 인증정보 기록 제외. 공식 참조 https://docs.aws.amazon.com/cost-management/latest/userguide/budgets-managing-costs.html 및 https://docs.aws.amazon.com/accounts/latest/reference/create-spend-limit.html . 코드/DB 변경 및 테스트 실행 없음.
