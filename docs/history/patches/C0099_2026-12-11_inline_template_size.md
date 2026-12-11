# C0099

## C0099 — 주소 검색 배포 템플릿 크기 보완
2026-12-11T11:40:48.985Z UTC (KST UTC+9) | C0098 5529ab4401cd69bcfee00d0dae8e238fcebbba32 backend/CI 실패. Run 48775028520 job 149948596262 로그: CloudFormation inline template exceeds 51200 bytes: 53943; deploy skipped. 생성 산출물에만 설명용 com.aws.cloudformation.Context 및 template/parameter/output Description 제거; 원본 인프라 문서, 모든 리소스/속성/보안/키/주소 검색 코드 유지. 동일 JSON UTF-8 크기 계산 51130/51200, 실제 CI/배포 재검증 필요. 잔여 여유가 작으므로 다음 backend 확장 시 승인된 private S3 아티팩트 방식 검토. 기존 이력 보존.
