# C0088 — 웹 지도·로드뷰 운영 배포 복구

2026-12-10 14:17:14 UTC | 기준 98c0c63. 실패 실행 48563750240에서 최초 뷰어 파일 map.css 업로드 실패를 확인했다. 기존 aws-site OIDC 역할의 WebsiteScope는 홈페이지 오브젝트만 허용했다. 기존 비공개 사이트 버킷의 map.html, map.js, map.css, map-config.js, roadview.html, roadview.js, roadview.css, roadview-config.js 8개에만 s3:PutObject를 추가했다. 기존 GitHub Secrets를 재사용했다.

CloudFormation jejuzipsa-website 변경 세트로 MapHeaders, RoadviewHeaders와 정확한 두 페이지 캐시 동작을 적용했다. 첫 시도에서 헤더 생성 시 AWS 보안 토큰 오류가 발생해 자동 롤백됐다. 기존 웹 인프라 실행 역할로 재시도해 UPDATE_COMPLETE를 확인했다. 임시 생성·롤백 IAM 권한은 제거하고 새 정책 두 개의 조회·수정 범위만 유지했다. 기존 CloudFront 배포, 메인 헤더, S3 및 세션 API 동작은 유지했다.

- [웹 재배포 48565580622](https://github.com/jejuzipsa/jejuzipsa_client/actions/runs/48565580622) 성공. 두 뷰어 8개 파일의 HTTPS 응답과 콘텐츠 일치를 워크플로에서 확인했다.
- Chrome에서 NGII 256px 타일, L10→L11 확대, 드래그 이동, 홈페이지 동일 출처 iframe 렌더링 확인. 제주 공용 좌표의 카카오 로드뷰 초기화와 실제 JPEG 파노라마 14개 수신 확인. 카카오 SDK의 eval 시도는 CSP에서 차단됐으나 렌더링은 성공했다.
- 두 운영 호스트에서 홈페이지 200/DENY 및 Cognito CSP, 지도 200/SAMEORIGIN 및 NGII CSP, 로드뷰 200/DENY 및 Kakao CSP 확인. 홈페이지 로그인 폼과 무인증 세션 복원 401 확인. 운영 계정의 새 로그인은 수행하지 않았다.
- Windows CRLF에서 지도·로드뷰 파일 목록 테스트가 실패하던 부분을 수정했다. npm.cmd test 72건 통과. 키 원문을 Git/로그에 기록하지 않았다. PC 프로그램, 빌드 및 배포를 변경하지 않았다.

롤백이 필요하면 기존 홈페이지 정책과 세션 동작을 유지하며 뷰어 경로 및 두 정책을 먼저 분리하는 CloudFormation 변경 세트를 검토한다. 기존 홈페이지 오브젝트 권한을 보존한다.
