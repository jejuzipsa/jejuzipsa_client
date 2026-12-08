# C0039 — Route 53 위임 및 HTTPS 검증

- 공개 Google DNS에서 Route 53 네임서버 네 개와 루트 A 응답을 확인했다. 일부 공개 리졸버 및 응답 경로에서 가비아 NS 또는 이전 A/AAAA 부재 응답이 캐시에 남아 있어 전파가 진행 중이다.
- 공개 DNS에서 얻은 주소로 jejuzipsa.kr HTTPS 200과 TLS 1.3, www.jejuzipsa.kr HTTPS 200과 TLS 1.3을 확인했다. 인증서는 두 도메인을 포함하고 두 응답은 제주집사 HTML이다.
- ACM은 ISSUED 및 ELIGIBLE이며 CloudFront에서 사용 중이다. 두 검증 CNAME이 공개 조회에서 기존 값과 일치한다.
- 기존 GitHub Actions 48105194149의 테스트, OIDC 인증, 정적 업로드와 HTTPS 검사가 성공했다. 해당 병합 이후 홈페이지 자산과 홈페이지 배포 워크플로가 바뀌지 않았다. 새 배포는 실행하지 않았다.
- AWS FREE / ACTIVE 상태와 시드니의 Cognito, DynamoDB, Lambda, API Gateway 제공 여부를 확인했다. 기존 저장소에는 로그인·세션·건물 API 경로가 있다. DNS 전파 확인 전 새 서비스 리소스는 생성하지 않았다.
