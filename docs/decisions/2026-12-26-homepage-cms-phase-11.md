# 11단계 — 운영 반영 (사용자 승인)
## 2026-12-26 19:22 KST — 운영 배포 착수
- 사용자 "진행해줘"로 직전 10단계의 실제 운영 반영 승인. 기준 main 7ea0a551c27aed9d3a87ce1abe927026ddf0d783, feature/homepage-cms a7a8b319ccff1c438772245eb3598f51731db13c (36 ahead, 0 behind), 최신 CI 51931299250 성공. 10단계 CI 51931187471 전체 168/168 및 PC/모바일 fixture 검증 성공.
- 현재 실행 환경 AWS CLI/인증 없음, 브라우저 GitHub 로그인 없음. 기존 GitHub Actions OIDC와 환경 승인만 사용; 새 키·자격 증명·IAM 정책·유료 서비스 생성하지 않음. 현재 스택 상태·백업 상태는 실제 AWS 접근 전 미확인.
- 운영 main 반영 전에 배포 워크플로우 보완: 기존 백엔드 계정과 서비스 역할 계정 일치 및 기존 안정 스택 확인, UPDATE change set 생성·검토, 삭제/교체/조건부 교체 및 Pool/Table/MediaBucket 변경 차단, 이전 파라미터 유지, 실제 실행 완료까지 대기. 기존 리소스 Retain 정책 보존. 원문 비밀/응답/이벤트 로그 미출력 기존 진단 규칙 유지. 향후 의도한 상태 리소스 변경은 별도 검토 후 이 가드를 수정할 수 있음.
- 기존 AWS website infrastructure의 main 인프라 파일 변경 push 트리거 추가(수동 실행도 유지). aws-infra-plan / aws-infra 환경 및 승인, OIDC 역할, 삭제/교체 금지 모두 그대로. 기존 수동 실행은 브라우저 로그인 필요해 자동 계획을 시작하도록 한 것이며 승인 우회 없음. 10단계 홈페이지 HTTPS gate가 백엔드 및 CSP 준비 전 S3 업로드 차단. 환경 승인 또는 배포 지연으로 gate 실패 시 해당 배포만 재실행.
- YAML 구문/bash -n 확인 및 CloudFormation 생성 43431/51200 bytes. 신규 AWS 전용 변경은 실제 워크플로우에서 확인 필요. 기존 기록 보존.
