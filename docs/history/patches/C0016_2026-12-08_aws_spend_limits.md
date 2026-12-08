# C0016 — AWS 지출 상한 및 긴급 차단


## C0016 — AWS Spend Limits 및 긴급 차단 검토
2026-12-08 21:25 KST 이후 논의 | 기준 99add21dcec67ea5f34f41c0f905faf2effee93a. 사용자 방향: 이상 과금 알림 즉시 차단, AWS 자체 지출 잠금 확인. 2026-09-16 AWS 신규 프로젝트 환경 Spend Limits 발표: 지원되는 Paid plan 프로젝트별 세전 지출 상한, 크레딧 제외, 50/75/90% 알림, 한도 도달 시 프로젝트 중지, 한도 상향 후 재활성화(일부 리소스 수동 재시작), 90일 미조치 시 프로젝트 데이터 영구 삭제 위험. 공식 발표 시작 한도 $20/월, 실제 가입 화면/지원 여부/리전 및 서비스 호환성 확인 전 확정 금지. 일반 계정 AWS Budgets 알림/Actions는 하드캡 아님, IAM/SCP 또는 EC2/RDS 중지 등 제한된 조치. 월 $10 실제 운영 목표 유지, 가능하면 $20 지출 상한 안전망과 $1/$5/$8/$10 알림 병행, API throttling/Lambda 동시성 제한 및 수동 긴급 차단 후보. 데이터 삭제/계정 폐쇄 금지, PC 로컬 저장 및 전송 대기열 보존, 차단 중 웹 중단 허용, 백업 검증. 공식 참고 https://aws.amazon.com/blogs/aws/aws-reimagines-the-getting-started-experience/ https://docs.aws.amazon.com/accounts/latest/reference/create-spend-limit.html https://docs.aws.amazon.com/cost-management/latest/userguide/budgets-controls.html . 계정/결제/인프라 변경 없음, 문서 전용, 실제 테스트 없음. 기존 기록 보존.
