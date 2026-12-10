# C0087

## C0087 — 키 등록 후 웹 지도 재배포 및 HTTPS 검증
2026-12-10 23:05:33 KST | 기준 5287c2c2a4a30b403f097c0ead3dfe478ec91eaf. 사용자가 NGII_MAP_KEY/KAKAO_MAP_JS_KEY 두 repository secret 등록 완료 보고. 실제 키 값은 조회·기록하지 않음. 웹 배포 workflow에 뷰어 HTML뿐 아니라 CSS/JS/config 4개 각각 HTTPS 조회·내용 동일 여부 검증 추가(cmp --silent, 원문 출력 없음); map.html의 SAMEORIGIN/frame-ancestors self 헤더 미적용 경고 추가. push로 최신 웹 재배포 시작. 기존 인프라 승인 경로 유지, 운영 권한 및 실제 지도 렌더링 미검증. 웹 우선 방침 유지, PC 저장소/로컬 빌드 변경 없음. 참고 .github/workflows/aws-website.yml 및 C0085, C0086. 이전 기록 보존.
