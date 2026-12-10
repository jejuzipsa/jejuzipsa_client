# C0088 — 지도 파일 업로드 및 헤더 변경 실패

2026-12-10 14:17:14 UTC | Actions 48563750240 map.css 업로드 실패. IAM 역할의 S3 객체 목록에 두 뷰어 자산 8개가 없었으며 대상 파일만 허용한 후 재배포 성공. 첫 CloudFormation 헤더 생성은 보안 토큰 오류로 UPDATE_ROLLBACK_COMPLETE. 기존 웹 인프라 역할을 사용해 재시도했고 기존 배포를 교체하지 않고 UPDATE_COMPLETE. 상세 검증은 [C0088](../patches/C0088_2026-12-10_map_deployment_recovery.md)에 기록했다.
