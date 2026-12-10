# C0084

## C0084 — 지도 배포 상태 명시 및 재배포
2026-12-10 22:41 KST | 기준 c1edd2932a671d184821d98e0d12ef2551bd0965. 사용자 지도 미표시 재제보, 최신 AWS 웹 배포 48542345236에서는 양쪽 뷰어 배포 키 부재로 건너뜀. 기존 성공/선택 배포 정책 유지하되 Actions 경고 및 실행 summary에 map/roadview 실제 HTML 배포 여부와 키 누락을 구분 표시. 새 push로 웹 배포 재시도. 키 원문 Git/로그 미기록, 등록 여부는 워크플로 실행 결과 확인 필요, 실 브라우저 제공사 인증 및 타일/로드뷰 미검증. 앱 P0117 연계. 참고 https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-commands#adding-a-job-summary ; https://github.com/jejuzipsa/jejuzipsa_client/actions/runs/48542345236 . 기존 이력 보존.
