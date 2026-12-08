# C0041

## C0041 — 공식 홈페이지·포트폴리오·고객 서비스 주소 분리 구상
2026-12-09T01:46:38.592+09:00 (KST) | 사용자 요구: 동일 제주집사 도메인에서 명함 QR로 접속하는 제주집사 포트폴리오 사이트를 운영하고, 현재 로그인 페이지는 나중에 주소 분리. 제안(확정 아님): jejuzipsa.kr 및 www.jejuzipsa.kr 공식 홈페이지, www.jejuzipsa.kr/portfolio 명함 QR의 고정 진입점, client.jejuzipsa.kr 기존 고객 서비스, admin.jejuzipsa.kr 관리자 서비스, api.jejuzipsa.kr 데이터 연동 API. QR 인쇄 후에도 포트폴리오 내부 변경 및 리디렉션으로 주소 유지 가능하도록 설계. 동일 등록 도메인 하위 경로·서브도메인 활용, 추가 도메인 구매 불필요; DNS, ACM 인증서 범위, CloudFront 라우팅 및 서비스 배포 방식은 실제 구현 시 결정. 기존 로그인 페이지 및 배포 정상 상태 유지, 포트폴리오 콘텐츠와 주소 상세는 추후 사용자 요구에 따라 결정. 이번 작업은 아이디어 및 방향 기록만, 실제 AWS/DNS/앱 코드/QR 변경 없음. 공식 참고 https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/CNAMEs.html ; https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/DownloadDistValuesCacheBehavior.html .
