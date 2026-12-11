# C0095 — 주소 키 반영


## C0095 — 공식 좌표 API 승인 및 백엔드 키 반영
2026-12-11 16:54 KST 이후 | 기준 0b7347290cff94e498aea4091da1130440641c71. 사용자가 공식 좌표 API 키 승인/깃 등록 완료 보고. 기존 JUSO_SEARCH_KEY/JUSO_COORD_KEY를 사용해 기존 시드니 AWS backend workflow 재배포. 워크플로에 두 비밀 입력의 존재 여부만 로그/요약에 표시, 값/길이/키 원문 출력 금지. 기존 NoEcho 파라미터 및 Lambda 환경변수 연결 유지. 업무 코드/DB/PC/로그인/지도 파일 변경 없음. 공식 제공 목록 https://www.data.go.kr/data/15056663/openapi.do 와 https://www.data.go.kr/data/15057017/openapi.do 확인. 승인 조건 및 국외 이용 범위 별도 확인 필요, 실제 주소 조회/좌표 반환/자동 핀/로드뷰 및 고객 데이터 확인은 미수행. 기존 alpha.72 수동 AWS 동기화 > 지금 동기화는 retry_pending=True로 미해결 주소 재조회 가능. 내장 로드뷰용 CloudFront 인프라 변경안은 C0094의 수동 실행 별도 필요. 배포 및 테스트 결과는 후속 기록. 이전 이력 보존.
