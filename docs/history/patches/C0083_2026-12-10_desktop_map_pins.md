# C0083


## C0083 — 공통 지도 PC 내장용 핀과 위치 선택
2026-12-10 KST | 기준 8f5e50925849a0c4e368ec43317361a618c4553a. P0113 후속, 로컬 alpha.67 연동. 등록 사이트의 직접 NGII 이미지 호출 유지. 웹 지도에 기존 핀 이름/관리 유형/건물주 hover, 클릭 및 수동 위치 선택, 전체 위치, 확대/축소 구현. PC가 isolated WebView 초기 스크립트로 로컬 핀 메타데이터를 메모리에만 전달하며 URL/HTTP 요청/저장소에 넣지 않음. JS는 textContent로 출력하고 nonce가 있는 제목 이벤트로 제한된 ID/좌표 및 상태만 전달(서버 API나 일반 RPC 없음). 외부 제공사 스크립트 없이 직접 이미지 호출, 로드뷰 독립 유지. 실제 도메인 인증/키 배포/S3 신규 파일 권한/CloudFront 정책 미확인; C0082 기존 웹 배포 48540616952 성공, 두 뷰어는 키 미등록으로 건너뜀. 테스트 추가, 실 Windows/브라우저 동작 검증 필요. 기존 로그인/업무 데이터 변경 없음. 참고 https://github.com/mashu3/tkwry/blob/v0.1.9/docs/usage.md ; https://www.ngii.go.kr/nlsc/service/api1 . 이력 보존.
