# CMS 1차 착수
2026-12-25 KST (정확한 시각 미확인, 22:42 이후).
기준: main의 CMS 가이드라인 7ea0a551, scripts/portal-shell.html 및 public/app.js의 operations/site_admin 구조 확인.
독립 feature/homepage-cms 브랜치 생성. lib/homepage-cms.mjs (22121af) 순수 콘텐츠 검증 및 게시 버전 생성, 감사 필드 공개 제외, 이전 버전 복원 시 새 버전 생성. tests/homepage-cms.test.mjs (0f92d0b) 5개 테스트 작성. 실행 검증은 아직 하지 않음.
현재 제목/대표문구/설명만 지원하는 초기 도메인 모델이며 실제 영속 저장, 서버 인가, 원자적 CAS, 초안, UI, 가격표, 이미지, 운영 연동 미구현. 다음 작업은 기존 백엔드 및 IAM 확인, 저장 어댑터와 인가 테스트, 관리자 편집 UI. 운영 main 병합/배포 및 AWS 변경 없음. 기존 기록 보존.
