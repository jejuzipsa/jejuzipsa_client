# C0075 CI failure


## C0076 — C0075 CI fixture 및 버전 단정 정정
2026-12-10T00:32 KST (분 단위 기록) | 기준 d4e52ca05fb8f3381853b426f250106a44e78773. CI run 48337394760 실패: admin-home VM fixture siteAdminEntry 미정의 2건, brand test 0.1.27 하드코딩 3건. 실제 코드의 기본 경로 fixture에 false 주입, 브랜드 버전 단정 0.1.28로 갱신. 신규 경로 테스트 유지. 배포 미실행 상태에서 후속 CI 트리거 위해 기존 workflow_dispatch가 아닌 public/app.js 주석을 변경해 배포 재개. 이전 기록 보존, 새 CI 및 실기기 미검증.
