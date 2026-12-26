# 10단계 — 통합 검수와 운영 배포 준비
## 2026-12-26 18:55 KST — 운영 전 준비
- 기준 main 7ea0a551c27aed9d3a87ce1abe927026ddf0d783, feature/homepage-cms 7a695ccdc3d0da25aa50ca4fa143c2ad7b649c52 (34 commits ahead, 0 behind). AGENTS.md, CMS 가이드라인 및 1~9단계, 기존 AWS workflow/CloudFormation 소스 참조. 9단계 CI 51929624990 전체 165개 통과 및 PC/모바일 실제 Chromium 격리 검증.
- main 대비 백엔드 리소스 제거 없음, API Gateway 6개 GET/POST 라우트 추가 및 실행 역할의 미디어 경로 Get/Put 범위 추가. 기존 Cognito, DynamoDB 테이블, S3 미디어 버킷, 기존 관리 API 및 지도 구성 유지. 홈페이지 인프라 변경은 기존 두 응답 헤더 정책의 YouTube nocookie iframe 허용에 한정. CloudFront 기존 /api/session/* 원본/캐시 비활성 경로 그대로 사용.
- 발견: main push에서 AWS backend deployment와 AWS website deploy가 독립적으로 자동 실행되므로, UI가 새 API보다 먼저 게시될 수 있음. 홈페이지 인프라 워크플로우는 별도 수동 실행이라 영상 및 보안 정책도 미적용 가능.
- 개선: 사이트 배포에서 S3 업로드 이전에 실제 HTTPS 공개 CMS 응답 형태/JSON/no-store, 익명 CMS·현장·기존 세션 API 401, 존재할 수 없는 공개 이미지 ID 404, 최상위 페이지 CSP의 지정 영상 출처 및 frame-ancestors none/X-Frame-Options DENY 확인. 읽기 전용 무인증 GET만 사용, 리다이렉트 금지, 요청/응답 본문 기록 없음. 최대 18회 재시도 후 실패 시 업로드 전 중지. IAM이나 환경 승인 정책에는 손대지 않음. 이 검사는 운영 환경에서 아직 실행하지 않음.
- 준비 검증: 새 gate 정상/오류/정책 비교 3개 자동 테스트, 생성 HTML 일치 및 CloudFormation 43431/51200 bytes. 실제 AWS 현재 스택/권한/환경 설정·공개 응답·장치 지도 인증은 현 세션에서 미검증(로컬 AWS CLI 없음). 실제 변경 대상 및 실행 순서는 아래.
 
## 승인 후 운영 반영 및 복구 절차
1. GitHub main/feature HEAD 및 비교 상태 재확인, 해당 HEAD CI 전체 성공 확인. 실제 AWS 계정/시드니 ap-southeast-2/기존 스택 및 승인된 환경, 운영 백업 및 복구 가능 상태 확인. 사용자 운영 반영 승인 전에는 병합·AWS 변경 금지.
2. main fast-forward 또는 일반 병합(강제 푸시 금지). 자동 backend와 website workflow가 시작됨. 새 홈페이지 배포는 위 gate 전까지 객체를 쓰지 않음. GitHub Actions AWS backend deployment 결과 및 jejuzipsa-backend 스택 상태 확인. Cognito/테이블/버킷 교체·삭제 예상 또는 실패 시 즉시 중단.
3. main의 AWS website infrastructure(.github/workflows/aws-website-infrastructure.yml) workflow_dispatch. 기존 plan 환경에서 change set 검토 후 기존 aws-infra 승인/적용. 기존 헤더 정책 외 예상치 못한 변경, 삭제/교체 시 중단. 홈페이지 gate 자체가 실패/시간 초과했으면 백엔드 및 인프라 정상 확인 후 같은 main의 AWS website deploy를 수동 재실행. 운영 배포 시 기존 CI, OIDC, aws-site 버킷/자산 allowlist, HTTPS 바이트 비교, 지도 키/응답 헤더 검사 사용.
4. 배포 후 HTTPS root/test alias/manage 진입, 로그인 및 기존 OTP, 사용자별 접근, 건물 목록/상세/시설 보고/지도/로그아웃, 공개 CMS 읽기·비공개 초안·관리자/현장 메뉴, PC/모바일 뒤로/앞으로 확인. 실제 운영 자료를 임의로 생성하거나 공개하지 않음. 관리자가 제공하는 테스트 데이터/계정으로 초안/사진·현장/게시/복원 검증, 운영 고객 정보 비노출 및 승인 후 정리. 실제 기기 및 지도·YouTube 검증 결과를 별도 기록.
5. 장애 시 이후 Git 커밋으로 변경을 되돌리고 이전 승인된 웹 자산을 복구하는 새 배포 진행. 현재 main 기록·CMS/현장 데이터·S3 객체를 강제 삭제하거나 Git 이력을 되감지 않음. 이전 프런트는 새 백엔드와 공존 가능하므로 우선 웹 복구, 필요할 때만 백엔드 복구를 별도 검토. 이전 코드로 복구 시 새 gate가 필요 없는 버전의 workflow 사용. 게시 콘텐츠 복원은 CMS 새 버전 기능 이용.
 
참조: .github/workflows/aws-backend.yml, aws-website.yml, aws-website-infrastructure.yml, scripts/aws-website-assets.txt, infrastructure/backend.json 및 website.json, 9단계 CI https://github.com/jejuzipsa/jejuzipsa_client/actions/runs/51929624990. 기존 기록 보존.

## 2026-12-26 18:56 KST — 최종 CI 검증 기록
- 커밋 4886efe0097b8ddb3da8adac6fa464f06620c082, Actions 51931187471 전체 168개 테스트 통과, 템플릿 43431/51200 bytes, 생성 HTML 일치. PC 1440×900 및 모바일 390×844 실제 Chromium 격리 fixture: 공개 메인/46개 가격표/로그인·OTP·세션 복원/건물·시설·보고서·이력/관리자 메뉴/CMS 초안·게시·미디어·복원/공사 등록·배정·일지·사진·상태 전환 통과. 로컬 관련 테스트 64/64.
- 운영 main은 7ea0a551c27aed9d3a87ce1abe927026ddf0d783 그대로임을 재확인. AWS 계정 및 실고객 데이터 변경 없음. 실제 HTTPS gate, 스택/권한/실기기 및 외부 지도·영상 연동은 운영 반영 승인 후 검증.
- CI: https://github.com/jejuzipsa/jejuzipsa_client/actions/runs/51931187471
