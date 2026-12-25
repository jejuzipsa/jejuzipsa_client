# 홈페이지 CMS 7단계 — 공개 사진·영상 관리
## 2026-12-26 08:52 KST — 구현 기록
- 선행: feature/homepage-cms 3186a36ce21d21ff923b3d2c89715344a7a6113e, CMS 가이드라인 및 6단계 가격표. 기존 main과 AWS 운영은 변경하지 않음.
- 사이트 관리자 전용 사진·영상 메뉴: 4개 페이지 첫 화면 배경 교체/초기 배경 복원, 서비스 소개별 사진·YouTube·텍스트 최대 6개 순서 변경/삭제. 메인 아래 콘텐츠 미추가, 기존 서비스 카드/가격 버튼 유지. 빈 섹션 숨김.
- JPG/PNG/WebP 입력을 브라우저 canvas로 WebP 2048px/768000 bytes 이하 변환(메타데이터 제거); 공개 승인 확인 필수. 서버 RIFF 구조/이미지 크기/형식 검증, 랜덤 불변 ID, S3 비공개 전용 prefix, 버전 참조 등록. 비공개 건물 현장 이미지와 자동 연동하지 않음.
- 공개 API는 활성 버전에서 참조하는 이미지에만 접근 가능, 초안 및 이전 미참조 이미지는 404. 관리자 미리보기는 JWT 및 기존 site_admin 권한 유지. 기존 텍스트 및 가격표 호환, 초안 저장/명시 게시/새 버전 복원 유지. 공개 이미지 no-store(복원 후 이전 이미지 재노출 방지), 아래 사진 lazy, YouTube는 클릭 후 iframe(nocookie) 및 외부 링크. CSP는 해당 정확한 호스트만 허용.
- 직접 영상 파일 업로드/카드 이미지 개별 교체/현장 사진 공개 복사/미사용 자산 정리/정교한 크롭 및 오버레이는 이후 검토. 버전 복원에 필요한 이미지는 삭제하지 않음. AWS 저장·요청·전송 사용량 및 미사용 파일 보관 비용은 운영 도입 전 확인.
- 근거: AWS S3 conditional writes https://docs.aws.amazon.com/AmazonS3/latest/userguide/conditional-writes.html ; HTTP API Lambda proxy 응답 https://docs.aws.amazon.com/apigateway/latest/developerguide/http-api-develop-integrations-lambda.html ; 기존 CMS/미디어 권한 구현과 CloudFormation /api/session/* 경로.
- 로컬 관련 테스트 51/51 통과, 생성 HTML 동일성, backend inline template 39293/51200 bytes, JS 문법 검증. 로컬 chromium 바이너리 부재로 브라우저 실행 불가, GitHub CI 별도 검증 예정. 실제 AWS, 유료 서비스, 고객 데이터, 기존 회원 권한 변경 없음.

## 2026-12-26 08:55 KST — 브라우저 검증 중 수정
- CI 51866926081 및 51867119989: 전체 단위 159개 통과, Chrome 이미지 업로드 400으로 브라우저 검수 실패. 실제 생성 WebP의 VP8X ICCP(0x20) 색상 프로필 확인. 브라우저에서 ICCP/EXIF/XMP 제거, VP8X 플래그 및 RIFF 길이 정정 후 기존의 서버 메타데이터/형식/용량 제한을 그대로 유지. 실제 이미지 파일 기반 재검증으로 변경.

## 2026-12-26 08:56 KST — CI 재검증 완료
- 수정 커밋 d66b18e484a486d1c7dc0901e28c2406a825b58c, GitHub Actions 51867263619 성공. 전체 단위 테스트 159/159, 생성 템플릿 39293/51200 bytes, PC 1440×900 및 모바일 390×844 브라우저 fixture에서 WebP 업로드 201, 초안 비공개 404, 게시 이미지 200, 가격표 46개, 공개 렌더, 이전 버전 복원 후 404 및 관리자/일반 이동 회귀 통과.
- 실제 운영 AWS 리소스와 실제 고객 계정, 모바일 실기기, 외부 YouTube 영상 재생은 검증하지 않았음. feature/homepage-cms에서만 완료, main 병합·운영 배포는 별도 승인 및 검수.
