# C0117 — PC 설치 안내 버전 갱신 및 미동기화 재조사

2026-12-16 01:44 KST | 사용자: 기존 건물 웹 관리 유형 미동기화 지속. 웹 C0116 배포/CI 성공. public/app.js는 service_mask 유효 정수 미수신 시 미동기화 표시, backend/portal.cjs는 portal-summary 누락 또는 유형 누락 시 미확인 유지. 실제 사용자 건물 레코드 및 PC 연결/리비전 미확인. PC P0171 alpha.114 CI 49589925599 성공, P0172 alpha.115 빌드 진행 중. 발견: public/version.json은 alpha.73으로 남아 있고 PC update_check가 이 파일을 사용, AWS 배포는 저장소 파일 그대로 게시 및 비교. 따라서 웹 설치 안내 및 자동 업데이트가 구버전으로 남는 문제 확인. GitHub 실제 alpha.114 설치형 릴리스 자산의 크기/sha256/배포 시각/URL을 검증하여 manifest만 갱신. 관리 유형을 임의로 추정하거나 AWS 실제 원장 변경하지 않음. 사용자 PC에서 설치 버전 및 AWS 동기화 창 해당 건물의 리비전/오류 확인 필요. 새 웹 CI/배포 검증 전, 이전 이력 보존.

검증 근거: https://github.com/jejuzipsa/PropertyManagement_JejuZipsa/releases/tag/v0.1.0-alpha.114-build-26643a4e 및 tests/update.test.mjs, .github/workflows/aws-website.yml. 실제 AWS 개별 건물 자료 미조회. 새 배포 결과 확인 필요.
