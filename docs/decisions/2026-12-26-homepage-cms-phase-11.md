# 11단계 — 운영 반영 (사용자 승인)
## 2026-12-26 19:22 KST — 운영 배포 착수
- 사용자 "진행해줘"로 직전 10단계의 실제 운영 반영 승인. 기준 main 7ea0a551c27aed9d3a87ce1abe927026ddf0d783, feature/homepage-cms a7a8b319ccff1c438772245eb3598f51731db13c (36 ahead, 0 behind), 최신 CI 51931299250 성공. 10단계 CI 51931187471 전체 168/168 및 PC/모바일 fixture 검증 성공.
- 현재 실행 환경 AWS CLI/인증 없음, 브라우저 GitHub 로그인 없음. 기존 GitHub Actions OIDC와 환경 승인만 사용; 새 키·자격 증명·IAM 정책·유료 서비스 생성하지 않음. 현재 스택 상태·백업 상태는 실제 AWS 접근 전 미확인.
- 운영 main 반영 전에 배포 워크플로우 보완: 기존 백엔드 계정과 서비스 역할 계정 일치 및 기존 안정 스택 확인, UPDATE change set 생성·검토, 삭제/교체/조건부 교체 및 Pool/Table/MediaBucket 변경 차단, 이전 파라미터 유지, 실제 실행 완료까지 대기. 기존 리소스 Retain 정책 보존. 원문 비밀/응답/이벤트 로그 미출력 기존 진단 규칙 유지. 향후 의도한 상태 리소스 변경은 별도 검토 후 이 가드를 수정할 수 있음.
- 기존 AWS website infrastructure의 main 인프라 파일 변경 push 트리거 추가(수동 실행도 유지). aws-infra-plan / aws-infra 환경 및 승인, OIDC 역할, 삭제/교체 금지 모두 그대로. 기존 수동 실행은 브라우저 로그인 필요해 자동 계획을 시작하도록 한 것이며 승인 우회 없음. 10단계 홈페이지 HTTPS gate가 백엔드 및 CSP 준비 전 S3 업로드 차단. 환경 승인 또는 배포 지연으로 gate 실패 시 해당 배포만 재실행.
- YAML 구문/bash -n 확인 및 CloudFormation 생성 43431/51200 bytes. 신규 AWS 전용 변경은 실제 워크플로우에서 확인 필요. 기존 기록 보존.

## 2026-12-26 19:26 KST — 운영 main 반영/승인 대기
- 기능 브랜치 커밋 a836d29ade5a6ff433b552c65de6dc8c89a9d1의 CI 51934190400 성공, 전체 170/170, PC 1440×900 및 모바일 390×844 실제 Chromium 격리 검수, 템플릿 43431/51200 bytes. main에서 37개 커밋 fast-forward, 기존 이력 보존. main CI 51934273345 성공.
- AWS 인프라 51934273356: plan 성공 (OIDC 인증, 기존 스택 UPDATE change set 및 삭제/교체 검사 모두 성공), apply는 기존 aws-infra 환경 승인 대기. 사용자에게 검토 및 승인 요청. 권한/승인 정책 변경 없음.
- AWS backend 51934273451: test 성공, deploy 진행 중. AWS website 51934273402: verify 성공(PC/mobile), deploy의 CMS HTTPS preflight 진행 중, 아직 웹 업로드/최종 HTTPS 검증 완료 확인 없음. 실제 스택/백업 세부 상태 및 운영 인증, 실기기 검사 미완료. 승인/실행 이후 이어서 검증하고 결과를 누적 기록.
- 배포 URL https://github.com/jejuzipsa/jejuzipsa_client/actions/runs/51934273356 ; https://github.com/jejuzipsa/jejuzipsa_client/actions/runs/51934273451 ; https://github.com/jejuzipsa/jejuzipsa_client/actions/runs/51934273402

## 2026-12-26 20:04 KST — 승인 후 백엔드 성공/인프라 실패 진단
- 사용자 기존 aws-infra 승인 완료. 백엔드 51934273451 성공 및 기존 미인증 API 차단 확인. 홈페이지 51934273402는 승인 대기로 HTTPS 게이트 18회 실패 후 S3 업로드 전에 안전 중지. 인프라 51934273356 apply에서 OIDC 인증 및 변경 세트 실행 후 UPDATE_COMPLETE 대기 실패(원문 사유 비출력). 실제 실패 원인/롤백 여부 미확인. 권한 확대 및 추가 적용 전 기존 plan 역할로 읽기 전용 스택 이벤트/공개 HTTPS 확인 workflow 추가. 기존 홈페이지 파일에는 변경 없음.

## 2026-12-26 20:06 KST — 진단 결과 및 사용자 조치 필요
- 읽기 전용 Actions 51938611264 성공(진단 실행 자체), 기존 aws-infra-plan 역할에서 DescribeStacks 및 DescribeStackEvents 조회 불가. 공개 HTTPS probe 역시 첫 요청 결과를 얻지 못해 gate 실패; 클라우드 브라우저 root 접속 시 HTTP 403/Site Unavailable. 이 결과만으로 운영 사이트 자체 장애와 실행 환경 접근 제약을 구별할 수 없음. 실제 CloudFormation 이벤트 미확인, 원인 확정 전 재배포나 보안 권한 변경 없음.
- 사용자 기존 AWS CLI에서 시드니 jejuzipsa-website 스택 상태 및 실패 이벤트만 조회해 전달 요청. 실제 스택 상태 및 원인 확인 후 수정/재시도. 운영 백엔드 배포 성공 및 기존 Git 기록 보존.

## 2026-12-26 20:08:47 KST — 사용자 CLI 이벤트 수신
- 2026-12-26 20:01:06.582 KST Headers UPDATE_FAILED / Resource update cancelled 1건. 취소 이벤트만으로 실제 원인(스택 롤백 개시 사유, 권한, 검증 오류 등) 확정 불가. 현재 StackStatus/StatusReason 및 최신 스택 이벤트 전체 상태(UPDATE_FAILED 필터 제거) 요청. 원인 확인 전 재배포/권한 변경 없음.

## 2026-12-26 20:09:53 KST — 실제 스택 롤백 및 1차 원인 확인
- 사용자 AWS CLI: UPDATE_ROLLBACK_COMPLETE (2026-12-26 20:03:32 KST). 20:01:05.831 PublicStaticHeaders CREATE_FAILED / Resource handler returned message: Access denied for operation 'AWS::CloudFront::R…' (pager 출력 중단); 20:01:06.582 Headers UPDATE_FAILED / Resource update cancelled는 연쇄 취소. 20:01:09 Headers UPDATE_COMPLETE, 20:03:31 PublicStaticHeaders DELETE_COMPLETE (롤백 정리). 원인 리소스 PublicStaticHeaders 생성 권한 거부 확인, 구체적 IAM action/role 확인 전 권한 변경 또는 재배포하지 않음. 백엔드 성공 유지, 홈페이지 업로드 미실행.

## 2026-12-26 20:11:27 KST — CloudFormation 상세 오류 확정
- 사용자가 확인한 PublicStaticHeaders CREATE_FAILED: "Access denied for operation 'AWS::CloudFront::ResponseHeadersPolicy'." HandlerErrorCode AccessDenied. 다른 12월 10일 과거 Map/Roadview 오류는 이번 실패와 별개. CloudFront 응답 헤더 정책 생성 과정에서 접근 거부; 정확한 거부 API/역할은 이 메시지에 미포함. CloudTrail us-east-1 해당 시각 관리 이벤트 및 스택 서비스 역할 확인 후 최소 권한 검토. 참고 AWS 공식 https://docs.aws.amazon.com/service-authorization/latest/reference/list_cloudfront.html 및 https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/logging_using_cloudtrail.html . 권한 확대 또는 재배포 미실행.

## 2026-12-26 20:17:53 KST — 대상 서비스 역할 확인
- 사용자 CLI에서 기존 CloudFormation 서비스 역할 JejuZipsa-WebsiteInfraService 확인. AWS 공식 CloudFront IAM 권한표 및 simulate-principal-policy 참고. 기존 역할의 ResponseHeadersPolicy 관련 권한에 대한 읽기 전용 시뮬레이션 요청; 확인된 누락만 추가 검토. 기존 IAM 정책 및 스택 변경 없음. 출처 https://docs.aws.amazon.com/service-authorization/latest/reference/list_cloudfront.html ; https://docs.aws.amazon.com/cli/latest/reference/iam/simulate-principal-policy.html .

## 2026-12-26 20:21:53 KST — 최소 추가 권한 제안
- 사용자 IAM 시뮬레이터 기본 리소스 *에서 Create/Get/GetConfig/Update/DeleteResponseHeadersPolicy 모두 implicitDeny. Create는 리소스 ARN 지정 불가로 누락 확인; 나머지는 리소스 수준 허용 가능하므로 * 결과만으로 기존 특정 정책 권한이 없다고 단정하지 않음. AWS CloudFront 공식 권한표 및 response-headers-policy ARN 확인. 기존 JejuZipsa-WebsiteInfraService에 사용자 승인/직접 실행으로 별도 임시 인라인 정책 제안: Create는 *, Get/GetConfig/Delete(신규 정책의 롤백 처리)는 해당 AWS 계정 response-headers-policy/*로 제한, Update는 해당 기존 Headers 정책 ARN만. 배포/롤백 검증 종료 후 임시 정책 제거 검토. S3/DynamoDB/Cognito/다른 CloudFront 리소스/일반 IAM 권한 확대 없음. 실제 권한 변경 아직 미확인. 기존 정책 덮어쓰기 없음. 출처 https://docs.aws.amazon.com/service-authorization/latest/reference/list_cloudfront.html .

## 2026-12-26 20:23:21 KST — 사용자 임시 IAM 정책 추가 성공 및 재시도
- 사용자 PowerShell 결과 SUCCESS, 임시 인라인 정책 JejuZipsa-CmsHeadersRelease-20261226 추가 명령 성공 보고. 실제 IAM 세부 적용은 실행 환경에서 독립 미검증. UPDATE_ROLLBACK_COMPLETE 상태에서 기존 실패 변경 세트 재사용 금지. infrastructure/website.json 최상위 Description의 sample→production 표현만 수정하여 기존 main 경로 트리거로 새 변경 세트 생성. Resources/Parameters 등 인프라 정의 동일. 기존 aws-infra-plan 및 aws-infra 승인 유지. 백엔드 재배포 없음. 인프라 및 홈페이지 실제 HTTPS 검증 완료 후 임시 정책 정리 필요.

## 2026-12-26 20:24:35 KST — 신규 인프라 계획 검증 완료 및 승인 대기
- 새 Actions 51940670180: plan 성공, apply 기존 aws-infra 환경 승인 대기. 사용자에게 신규 승인 요청. 사이트/백엔드 재배포 및 임시 권한 회수는 아직 하지 않음. https://github.com/jejuzipsa/jejuzipsa_client/actions/runs/51940670180

## 2026-12-26 20:40 KST — 인프라 적용 성공 및 실제 HTTPS gate 오류 수정
- 사용자 aws-infra 승인 후 51940670180 apply 성공(20:35:56 KST Infrastructure update completed). 백엔드 기존 성공 유지. 홈페이지 기존 run 51934273402 재시도 #2의 gate 실패, 업로드 전 중단.
- 진단 51942225554 실제 curl HTTPS: root 200, 공개 CMS 200/no-store, 관리자 CMS 및 현장 익명 요청 401, 없는 이미지 404; root CSP YouTube 허용 및 frame DENY 확인. Node fetch는 첫 요청 응답 미수신. 공개 도메인 /api/session (슬래시 뒤 없는 경로)은 403; 기존 CloudFront 경로는 /api/session/*, 기존 포털은 구성된 API Gateway 직접 주소 사용. 백엔드 직접 /api/session 401은 기존 배포 로그에서 통과. 따라서 인증을 약화시키지 않고 검증 주소를 기존 실제 API로 정정, 공개 CMS 401/404/no-store/CSP 검증 그대로.
- 실제 홈페이지 배포의 기존 curl HTTPS 전송 방식 사용(HTTPS만, 리다이렉트 미허용, 자격 증명 미전달, 응답 본문 비기록, 제한 시간/크기, 임시 파일 삭제). legacy session 검사는 기존 AWS_BACKEND_CONFIG.apiOrigin에서 직접 401 확인. 구체적 안전한 실패 종류만 로그에 표시. 로컬 68/68 (새 curl/기존 세션 origin 검증 포함). 새 main 배포 workflow를 통해 전체 테스트/PC·모바일/실제 HTTPS 업로드 확인 예정. IAM 임시 정책 회수는 모든 운영 검증 이후.

## 2026-12-26 20:43:32 KST — 운영 배포 및 HTTPS 검증 성공
- AWS backend 51934273451 성공, website infrastructure 51940670180 성공, website 51942522336 성공(커밋 bffd738c6e492a136d82eca5cb2a96448e0c0885). CI 51942522273 전체 172/172. PC 1440×900 및 모바일 390×844 격리 브라우저 회귀 통과. 실제 CMS 공개 JSON/no-store, CMS/현장 익명 401, 기존 API Gateway 세션 401, 존재하지 않는 사진 404 및 CSP/DENY preflight 통과. 실운영 root /, /?manage=1, /test_page, JS/CSS/버전 이미지와 HTTPS 본문 비교 및 WebP 유형 검증 성공. root 200, 124412 bytes, TTFB 0.467초(단일 runner 관측). 두 지도 viewer 업로드/HTTPS/임베딩 헤더 확인; 외부 지도/로드뷰 실제 타일 렌더링, YouTube 외부 렌더링, 실제 운영 계정/OTP 및 물리적 기기 검증은 하지 않음. 기존 고객 데이터 변경/신규 데이터 입력하지 않음. 임시 인라인 정책 JejuZipsa-CmsHeadersRelease-20261226은 사용자 CLI로 제거 안내(아직 제거 확인되지 않음); 향후 신규 CloudFront 헤더 정책 관리 시 별도 최소 권한 승인 필요.
- 최종 배포 https://github.com/jejuzipsa/jejuzipsa_client/actions/runs/51942522336 ; CI https://github.com/jejuzipsa/jejuzipsa_client/actions/runs/51942522273 ; 인프라 https://github.com/jejuzipsa/jejuzipsa_client/actions/runs/51940670180 . 기존 실패 이력 유지.

## 2026-12-27 00:00:19 KST — 임시 배포 권한 정리
- 사용자 PowerShell에서 aws iam delete-role-policy --role-name JejuZipsa-WebsiteInfraService --policy-name JejuZipsa-CmsHeadersRelease-20261226 실행 후 오류 없이 프롬프트 반환 보고. 임시 인라인 정책 제거 명령 정상 종료로 보임(별도 IAM 조회로 독립 확인하지 않음). 기존 IAM 역할 및 기존 정책 보존. 운영 배포 결과 유지. 실계정/실기기 지도와 영상 검증은 사용자 확인 대기.
