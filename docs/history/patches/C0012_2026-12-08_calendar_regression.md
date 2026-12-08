# C0012


## C0012 / v0.1.11 — 청소 달력 회귀검사 이름 충돌 수정
2026-12-08 20:41 KST | 기준 abe2a2301e8892818d7cd017f9ca2fb6bea83e81. C0011 CI 48052025090: JS 구문검사 성공, npm test 17/18 성공, 1 실패. 원인 기존 공개 체험 제거 회귀 검사의 `const sample=` 문자열과 새로운 일정 기준일 변수 이름 충돌(새 공개 체험 기능 아님). 날짜 변수 snapshotDate로 변경, 기존 회귀 검사 유지, 자산 버전 갱신. C0011 Vercel production READY 확인. 새 CI/배포 검증 대기, 브라우저 로그인 및 실제 동기화 미검증. 보안/API/실데이터 정책 변화 없음. 이전 기록 보존.

변경: public/app.js, public/index.html, package.json, tests/brand.test.mjs, docs/STATUS.md, CHANGELOG.md. npm test 및 node --check 재검증.
