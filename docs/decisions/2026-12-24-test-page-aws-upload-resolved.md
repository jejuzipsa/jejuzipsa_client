# 2026-12-24 테스트 홈페이지 배포 후속 기록

[업로드 장애 기록](2026-12-24-test-page-aws-upload-blocked.md) 이후 조치. 96f2ee3은 문서 변경으로, 배포는 6aa6187의 [실패 작업 재실행](https://github.com/jejuzipsa/jejuzipsa_client/actions/runs/51497627183/attempts/2)으로 진행했다.

## IAM 변경

aws-site 환경의 JejuZipsa-WebsiteDeploy 역할에 인라인 정책 TestPageExactUploads를 추가하고 AWS에서 다시 읽어 확인했다. 기존 WebsiteScope, OIDC 신뢰 정책, 운영 인증 및 조직 정책은 변경하지 않았다. 사전 시뮬레이션은 Organizations 단계에서 explicitDeny를 반환했다.

JejuTestPage-96f2ee3.json (SHA-256 9B44E1BC82DE1C68DD0BA4CDA29DAD4AE98191ED99D76E4D321AC8C1701B1AD6)의 허용 작업은 s3:PutObject 하나다. jejuzipsa-website-site-vvktcrpxlgko 버킷의 다음 키로 한정했다.

- test_page
- test-page.css
- test-page.js
- test-page-ci.svg
- test-page-hero.webp
- test-page-management.webp
- test-page-property.webp
- test-page-cleaning.webp

권한 원복 시 이 역할에서 TestPageExactUploads만 제거한다. 이미 업로드된 객체는 유지된다.

## 검증

배포 작업 159156736944 성공. GitHub Actions에서 8개 HTTPS 응답 본문과 빌드 결과가 일치했고 test_page HTML 유형 검사도 통과했다. 배포 중 403이었던 아래 두 주소 모두 업로드 후 별도 GET 요청에서 HTTP 200, text/html; charset=utf-8, 22,157바이트를 반환했다.

- https://jejuzipsa.kr/test_page
- https://www.jejuzipsa.kr/test_page