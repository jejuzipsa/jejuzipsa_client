# C0036 — AWS 자동 배포 검증과 사용자 도메인 준비

- PR #1을 최신 main에 병합했다. 병합 커밋은 `23332366b32bb6e058109c6bd02cef2c4a266724`이다.
- GitHub에서 aws-site, aws-infra-plan, aws-infra 환경을 확인했다. 홈페이지 환경에 필수 검토자가 없고 인프라 적용 환경에는 검토자 규칙이 있다.
- [Client portal CI](https://github.com/jejuzipsa/jejuzipsa_client/actions/runs/48105194026)와 [AWS website deploy](https://github.com/jejuzipsa/jejuzipsa_client/actions/runs/48105194149)가 성공했다. 홈페이지 배포는 수동 승인 없이 시작됐으며 OIDC로 인증한 뒤 S3 업로드와 CloudFront HTTPS 응답 본문 일치를 검증했다.
- AWS MCP에서 FREE / ACTIVE를 확인했다. 기존 CloudFront 주소를 유지했다.
- jejuzipsa.kr 및 www.jejuzipsa.kr을 포함하는 비내보내기 ACM 공개 인증서를 us-east-1에서 요청했다. 가비아의 기존 www CNAME이 해당 배포를 가리키고, 루트에 A/AAAA 레코드가 없음을 확인했다. 검증 CNAME은 운영자에게 별도 전달했다. 인증서 발급 및 CloudFront 별칭 적용은 DNS 검증 이후 진행한다. 루트 DNS 연결 방식은 아직 미정이다.
