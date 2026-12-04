# jejuzipsa_client v0.1.0

제주집사 건물주 전용 열람 웹서비스. 기존 PropertyManagement_JejuZipsa 로컬 프로그램의 SQLite 원본은 독립 유지.

## 실행
Node.js 22: npm test, npm start → http://127.0.0.1:3000. 로그인 화면의 샘플 화면 둘러보기로 가상 데이터 확인. 실제 로그인·데이터 송수신은 잠금 상태(503). 초기 화면은 실제 비밀번호를 전송하지 않는다.

## Vercel Import
GitHub jejuzipsa/jejuzipsa_client / main 선택. Root Directory: ./ (저장소 최상위), Framework Preset: Other, Output Directory: public, Build Command: 미설정, Install Command: 기본값, Node.js: 22.x. vercel.json 포함. 환경변수는 초기 샘플 배포에 필요 없음. 프로젝트 이름에 밑줄이 허용되지 않으면 jejuzipsa-client 사용. 이 단계에서 실제 데이터 업로드 및 고객 로그인 금지.

## 구조
public/ 화면, api/ 잠금 API, lib/ 서버 보안 기본 함수, tests/ 회귀 테스트, docs/ 개발 기록. 이전 ZIP의 초기 구조를 기반으로 저장소 초기화. Next.js 대신 표준 Node.js/HTML로 초기화(추후 필요 시 전환 가능). AWS 이전 시 Node 서버/컨테이너와 저장소 어댑터 경계 유지.

현재 공개 저장소로 확인됨. Private 전환 권장. 비밀번호, 실고객 자료, 환경변수 값, 계약서, 키, 계좌, DB는 Git에 저장 금지. 실제 운영 전 인증 및 권한 저장소, MFA 재사용 방지, 업로드 검증, 상용 요금제·개인정보 처리 검토 필요.
