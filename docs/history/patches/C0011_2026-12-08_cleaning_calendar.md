# C0011 — 고객용 청소 일정


## C0011 / v0.1.10 — 고객용 청소 일정 달력
2026-12-08 20:39 KST | 기준 0266a7db127324867b973bc2c7ffdc62d911efde / v0.1.9. 사용자 요청: 커스터머 사이트 청소 업데이트. PropertyManagement_JejuZipsa P0065/P0066/P0068/P0069의 청소·로컬 편집 정책 참조. 현재 고객 사이트는 초기 관리자 단일 인증 + 인증 후 가상 건물 API, 실제 스냅샷 503. 기존 로그인/브랜드/프로필/건물 조회 유지, 상세 상단 호실 관리 다음 청소 관리 탭 추가. 동일 인증 및 건물 권한 확인 후 해당 건물 가상 일정만 detail API에 포함, 월별 달력/이전 다음 달/날짜 선택/월 전체, 예정·완료·취소 표시와 건수, 종류/호실/완료 시각 조회. 모바일 반응형 기존 회색 테마. 고객 읽기 전용, 실제 청소 완료 처리·수정 API·PC 업로드·다중 계정·AWS 미구현/기존 잠금 유지. 고객 자료 및 실제 비밀번호 미사용. 현재 가상 데이터로 표시 명시. 기존 브랜드/API 테스트 버전 갱신 및 청소 조회/POST 거부 회귀 추가. 로컬 git clone은 DNS 제한으로 실패, GitHub CI 및 Vercel 빌드 확인 예정; 실제 인증 브라우저 검증 미실행. 기존 Vercel 프로젝트 연결 사용, 환경변수/인증/Redis 변경 없음. 새 기록으로만 롤백.

변경: public/index.html, public/app.js, public/style.css, lib/portal-auth.mjs, package.json, tests/brand.test.mjs, tests/api.test.mjs, README.md, docs/STATUS.md, CHANGELOG.md, docs/ARCHITECTURE.md, docs/SECURITY.md, 본 패치. 테스트 npm test. 실제 PC 자료 연결은 별도 인증/인가 및 승인된 동기화 구현 이후.
