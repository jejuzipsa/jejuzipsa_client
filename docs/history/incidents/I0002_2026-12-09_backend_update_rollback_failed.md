# I0002 — CloudFormation 롤백 정지

2026-12-09 13:58:44 UTC | 배포의 Execution 갱신과 롤백에서 iam:PutRolePolicy AccessDenied(403). 스택이 UPDATE_ROLLBACK_FAILED여서 후속 배포도 중단됐다. 서비스 역할에 기존 Lambda 역할의 인라인 정책 갱신만 허용하고 리소스 건너뛰기 없이 롤백을 재개했다. 복구 뒤 최신 백엔드 배포가 성공했다. 이후 템플릿의 IAM 및 API 경로 변경 시 기존 CloudFormation 서비스 역할의 대상 작업을 함께 확인한다. [C0061](../patches/C0061_2026-12-09_aws_rollback_recovery.md)
