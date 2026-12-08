# C0037 — CloudFront 사용자 도메인 HTTPS

가비아에서 등록한 검증 CNAME 두 개가 ACM 값과 일치했고 us-east-1 인증서가 ISSUED 상태로 전환됐다. CloudFormation으로 기존 CloudFront 배포에 jejuzipsa.kr과 www.jejuzipsa.kr 별칭을 설정했다. TLS 정책은 TLSv1.2_2025이고 인증서 ARN은 스택 파라미터로 전달한다. 인프라 변경 세트는 기존 파라미터를 재사용한다.

- www.jejuzipsa.kr 공개 DNS: HTTPS 200, TLS 1.3, 제주집사 HTML 및 올바른 인증서 확인.
- jejuzipsa.kr CloudFront 대상 직접 검증: HTTPS 200, TLS 1.3, 올바른 인증서 확인. 공개 DNS에 A/AAAA 접속 레코드가 없어 일반 접속은 아직 대기.
- 기존 CloudFront 기본 도메인: 공개 DNS HTTPS 200.
- FREE / ACTIVE 확인. DNS 사업자 현황과 기존 Vercel 경로를 유지한다.
- AWS MCP 재조회에서 CloudFormation UPDATE_COMPLETE 및 CloudFront Deployed 상태를 확인했다.
