# C0001 / 2026-12-04
초기 개발용 로그인 페이지/가상 대시보드, 호실 필터·보고서 자리, Vercel 설정 및 보안 함수, 실패 폐쇄 API, CI 작성. 실제 인증/저장소/전송/보고서 미구현.
기존 ZIP의 보안 테스트 5/5 로컬 통과 확인. 원격 초기 커밋 신규 CI 및 Vercel Import/화면 검증 대기. 공개 저장소 확인, 운영 전 Private 권장.
다음: 사용자가 Vercel Import 후 URL 확인 → 모바일 UI 및 인증 스토리지 구현 → 로컬 전송 스키마·인가 테스트 → 실제 운영 전 보안 검증. 기존 로컬 프로젝트 변경 없음.

## C0002 / v0.1.1 / 2026-12-04
사용자 요청: 기존 로그인 페이지 문구 및 전체 카드 구성 보존, 아이콘/배경/색상만 변경. 제공한 별도 넥타이 돌하르방과 제주도 윤곽 이미지를 경량 SVG로 벡터화(원본 윤곽 근사, 회색 테마에 맞춘 선색), 메인 소개 패널·헤더·파비콘·배경 적용. 명함 전체 및 연락처/QR, 워터마크 색상 참고 원본은 저장소 제외. 세 번째 참고 캐릭터 채움 RGB(148,157,170) #949daa 및 대표 선색 #4e5764를 기준으로 전역 회색 계열 재정의, 버튼은 가독성 위해 진한 슬레이트. 오류/미납 붉은 의미색 유지. 기존 제목/설명/로그인 폼/샘플 및 대시보드 동작 유지. 폭 760 이하 또는 세로 1050 이하에서 동일 요소 세로 배치, 모바일에서도 캐릭터와 제주 윤곽 유지. 로컬 서버 SVG 경로 명시. 보안/API 변경 없음, 실제 로그인 잠금 유지. C0002 CI 및 실브라우저/배포 확인 대기.

## C0003 / v0.1.2 / 2026-12-04
C0003 사용자 정정: 기존 명함 카드 느낌의 흰 배경 및 직사각형 외곽 제거. 기존 전신 SVG에서 배경/프레임 경로를 제거하고 블루그레이 패널에 어울리는 밝은 선색의 투명 전신 캐릭터 적용(별도 그림자 제거). 헤더와 브라우저 파비콘은 얼굴/모자/나비넥타이만 단순화한 별도 정사각형 SVG, 헤더 카드 배경도 제거. 파비콘 캐시 갱신 쿼리 추가. 기존 로그인 문구/레이아웃/색상 테마/제주 윤곽/반응형/보안 기능 유지. C0002 CI 47335510438 성공 확인. C0003 자산/문구/경로/투명성 정적 테스트 추가, 실제 브라우저 및 작은 아이콘 가독성은 검증 대기.

## C0004 디자인 검토 (구현 전)
2026-12-04 KST | 사용자 디자인 정정 제안 (C0004 예정): 기존 로그인 문구 및 카드 레이아웃 유지. 제주도 윤곽을 소개 카드 하단 절반 이상에 걸쳐 확대, 전신 돌하르방은 사용자 표시 위치인 우측 상단 쪽으로 이동, 선색은 제주도 윤곽과 동일한 은은한 회색 톤. 먼저 제공한 독립 돌하르방 원본의 흰 배경과 외곽 사각 프레임 제거, 내부 모든 선 보존 및 디테일 개선한 투명 자산 검토. 자산 확정 전 웹 코드/배포 변경하지 않음. 이전 C0003 이력 보존.

## C0004 / v0.1.3 / 2026-12-04
C0004 구현: 사용자가 지정한 1번 머리/보타이, 2번 테두리 있는 기본 전신, 3번 테두리 없는 전신을 공식 자산 역할로 구분, 실제 첨부 RGBA 알파 윤곽에서 SVG 추적 및 ICO(16/32/48) 생성. 원본 WebP 바이트 직접 푸시 제약으로 원본은 별도 ZIP 보존, Git은 SVG/ICO 파생본 및 원본 해시/역할 기록. 기존 임의 아이콘 교체. 로그인 패널 하단 57% 제주 윤곽, 전신은 우측 위로 이동 및 제주 윤곽과 동일 #dce2e9/opacity .24, 모바일 그림 영역 따로 유지. 기존 문구·폼·테마·기능 보존. 명함/개인정보 및 참고 워터마크 제외. C0003 CI 47336153883 성공. C0004 CI 및 실제 Vercel 화면 확인 대기.

## C0005 / v0.1.4
2026-12-04 22:04 KST 사용자 요청: 로그인 소개 카드의 전신 돌하르방만 제거하고 제주도 윤곽 그래픽 단독 유지. 헤더 머리/보타이 및 파비콘, 등록된 전신 브랜드 SVG와 ICO 보존. 화면 노출 영문 브랜드/소개/로그인/대시보드/푸터 문구 전부 한글화, 예시 건물 명칭 및 체험 화면 문구 통일. 기존 제목·설명·카드 구성·회색 테마·제주 윤곽 크기(하단 57%)·반응형 및 인증 잠금 유지. 내부 코드/파일명/API 변경 없음. C0004 CI 47339262087 성공 확인. C0005 CI와 실제 Vercel 화면 검증 대기.

## C0006 / v0.1.5
2026-12-04 22:08 KST | C0006: 제주집사 공식 CI는 사용자 지정 머리/보타이 아이콘 왼쪽 + 한라산체 ‘제주집사’ 오른쪽. 단독 회사명/포트폴리오/프로그램 CI에도 한라산체 사용(일반 문장 중 회사명 제외). 일반 UI 제주고딕, 장문·문서 디자인은 제주명조 선택 사용. 기존 카드 구조, 문구, 회색 테마, 제주도 단독 배경 유지. 첨부 제주 폰트.zip 22바이트 빈 ZIP이어서 원본은 확보 못함. 공식 제주도 서체 이용 안내 확인 후 웹폰트 공개 배포본 3개를 GitHub에서 동일 blob SHA로 복사, WOFF2 자체 호스팅, 외부 CDN 요청 없음. 하단 출처 표기. 서체 자체 유료 양도/판매 금지. C0005 CI 47340440794 success 확인. 신규 자동 테스트 및 실제 렌더링 대기.

## C0007 / v0.1.6
2026-12-04 KST | C0007 초기 관리자 단일 인증 및 전체 건물 목록. 기출문제 lib/admin-auth.js/api/admin-auth.js의 scrypt/Redis/세션 만료/로그인 제한 참조. 평문 비밀번호·해시·토큰 Git 제외, 독립 환경변수 및 별도 Redis. 초기 요청 임시 비밀번호 길이 예외는 로컬 해시 생성 도구만 허용. 사이트관리자/위탁관리자/건물주 역할 및 서버 인가 필터 분리, 현재 사이트 관리자만 실계정 구성 가능. 서버 가상 건물 3개 목록 및 상세 공유 디자인. 기존 공개 체험/CI 유지. 실자료 수신 503, 다른 계정 DB/계정 관리/MFA/감사 로그 미구현. Vercel 팀 403, 환경변수 설정/Redis 연결/배포 로그인 검증 대기. C0006 CI 47341302277 success 확인. 신규 테스트 추가.
설정: docs/ADMIN_SETUP.md 참조.

## C0007 후속 설정 (2026-12-04 22:18 KST)
2026-12-04 22:18 KST | C0007 후속 설정: 사용자 Vercel 팀 접근 승인 후 jejuzipsa_client 프로젝트 확인. Production에 관리자 아이디, scrypt 해시(Sensitive), 정식 접속 origin(Encrypted) 환경변수 3종 등록 및 키/타입/환경만 재확인. 값 및 비밀번호는 Git 기록 제외. C0007 CI 47341953023 completed/success. Upstash 통합 설치 확인, 새 Redis 인스턴스 생성/프로젝트 연결은 현재 도구에서 지원되지 않아 사용자 대시보드 작업 필요. 기존 기출문제 Redis/자격 증명 재사용 금지, 무료 플랜 가능 여부 확인 후 생성(유료 변경은 사용자 승인 필요). Redis 연결 후 Production 재배포 및 실제 로그인/세션 검증 진행. 실고객 데이터 미연동.

## 개발용 Redis 공유 결정 (C0007 후속)
2026-12-04 22:24:58 KST | 사용자 결정: 개발 단계에는 기존 gichul-law-api Upstash Redis를 임시 공유, 실제 고객 정보 연동 전 독립 저장소로 분리. 이전 별도 저장소 강제 방침의 개발 전용 예외이며 키 접두사 jejuzipsa-client:v1: 유지, 기출문제 키 변경/삭제 금지. 공유 Redis 자격 증명 및 사용량은 분리되지 않음. 기존 프로젝트 KV_REST_API_URL/TOKEN Sensitive 등록 확인, 값 재조회 불가로 복사 미실행. Vercel Storage에서 기존 데이터베이스를 새 프로젝트 Production에 추가 연결할 필요. 연결 후 재배포 및 관리자 로그인 검증. 고객 자료 전송 API 503 유지.

## Redis 연결 및 재배포 확인
2026-12-04 22:36:42 KST | C0007 후속: 사용자 기존 Redis Production 연결 완료. KV_REST_API_URL/TOKEN 포함 KV 5종 및 JZ 3종 키/타입/환경 확인(비밀값 미조회/미기록). 기존 생성 scrypt 검증값과 지정 임시 비밀번호 일치 로컬 검증. 공유 Redis CI 47343582849 success. 운영 재배포 dpl_769g1yT5T1DFm6adeZzSNpYorS6A READY, 대상 커밋 722b3b6ba9cf4471b8ef6605245991975d8831c7, 정식 도메인 alias 성공. 실행 환경 DNS 제한으로 실제 HTTPS 로그인/Redis 통신 검증 전. 사용자 브라우저에서 로그인 테스트 필요. 실고객 데이터 및 MFA 미연동, 독립 Redis 전환 예정.

## C0008 비밀번호 입력 표시 보정
2026-12-04 22:39:19 KST | C0008 / v0.1.7: 사용자 화면에서 비밀번호 타이핑 시 커서 이동하지만 마스킹 문자가 공란으로 표시. 입력 요소가 제주고딕을 상속하는 CSS 확인. 웹폰트의 마스킹 글리프 문제로 추정(실제 브라우저 재현 및 글리프 원인 확인 전). 비밀번호 입력창만 Arial/Segoe UI/system-ui/sans-serif 적용, 글자색과 커서색 명시, type=password 및 autocomplete 유지. 제주고딕 일반 UI/한라산체 CI/레이아웃/서버 인증 변경 없음. 스타일 버전 쿼리 갱신. 회귀 테스트 추가, CI 및 실브라우저 입력/로그인 확인 대기.

## C0009 로그인 화면 간소화
2026-12-04 22:46:32 KST | C0009 / v0.1.8: 사용자 첨부 화면의 붉은 X 표시 반영. 비로그인 헤더 우측 건물주 전용 서비스 숨김(인증 후 실제 역할만 표시), 소개 상단 건물주 전용 서비스 / 01 제거, 로그인 상단 건물주 전용 접속 제거, 로그인 폼 하단 구분선/체험 화면 버튼/초기 개발 안내 제거. 공개 체험 데이터 및 이벤트도 삭제하여 누락 요소 JS 오류 방지. 기존 CI/제주 윤곽/소개 문구/로그인 폼/오류 안내/관리자 로그인 후 가상 건물 및 인증 보안 유지. 화면에 인증정보 오류가 표시되나 사용자가 디자인부터 요청하여 인증 설정 및 비밀번호 변경하지 않음. C0008 CI 47345931069 success. 새 테스트 및 버전 쿼리 적용, 실제 브라우저 및 신규 CI 검증 대기.

## C0010 내 프로필 및 비밀번호 변경
2026-12-04 22:56:23 KST | C0010 / v0.1.9: 인증 후 상단 내 프로필, 아이디/권한 표시, 현재 비밀번호 및 새 비밀번호 확인, 12~256자, 현재 비밀번호 재확인, Origin 및 세션 검증, 5회/15분 제한. 기존 기출문제 비밀번호 변경 방식 참고. Redis 전용 durable 해시+초기화 표식, 기존 환경변수는 최초 초기화용, 변경은 Lua CAS로 계정 해시 비교 및 현재 세션 폐기, 이전 해시 기반 모든 세션 무효. 변경 후 재로그인. 초기 해시 환경변수는 Redis 초기화 및 새 암호 로그인 확인 후 운영에서 제거 권장(전체 Redis 키 삭제 시 초기 비밀번호 복귀 방지). 실계정 비밀번호 변경/환경변수 수정은 이번 패치에서 수행하지 않음. 관리자만 현재 실계정 지원; MFA 및 실고객 데이터 미연동. C0009 CI 47347117081 success, 새 mock 테스트 및 Vercel 실제 확인 대기.


## C0011 / v0.1.10 — 고객용 청소 일정 달력
2026-12-08 20:39 KST | 기준 0266a7db127324867b973bc2c7ffdc62d911efde / v0.1.9. 사용자 요청: 커스터머 사이트 청소 업데이트. PropertyManagement_JejuZipsa P0065/P0066/P0068/P0069의 청소·로컬 편집 정책 참조. 현재 고객 사이트는 초기 관리자 단일 인증 + 인증 후 가상 건물 API, 실제 스냅샷 503. 기존 로그인/브랜드/프로필/건물 조회 유지, 상세 상단 호실 관리 다음 청소 관리 탭 추가. 동일 인증 및 건물 권한 확인 후 해당 건물 가상 일정만 detail API에 포함, 월별 달력/이전 다음 달/날짜 선택/월 전체, 예정·완료·취소 표시와 건수, 종류/호실/완료 시각 조회. 모바일 반응형 기존 회색 테마. 고객 읽기 전용, 실제 청소 완료 처리·수정 API·PC 업로드·다중 계정·AWS 미구현/기존 잠금 유지. 고객 자료 및 실제 비밀번호 미사용. 현재 가상 데이터로 표시 명시. 기존 브랜드/API 테스트 버전 갱신 및 청소 조회/POST 거부 회귀 추가. 로컬 git clone은 DNS 제한으로 실패, GitHub CI 및 Vercel 빌드 확인 예정; 실제 인증 브라우저 검증 미실행. 기존 Vercel 프로젝트 연결 사용, 환경변수/인증/Redis 변경 없음. 새 기록으로만 롤백.


## C0012 / v0.1.11 — 청소 달력 회귀검사 이름 충돌 수정
2026-12-08 20:41 KST | 기준 abe2a2301e8892818d7cd017f9ca2fb6bea83e81. C0011 CI 48052025090: JS 구문검사 성공, npm test 17/18 성공, 1 실패. 원인 기존 공개 체험 제거 회귀 검사의 `const sample=` 문자열과 새로운 일정 기준일 변수 이름 충돌(새 공개 체험 기능 아님). 날짜 변수 snapshotDate로 변경, 기존 회귀 검사 유지, 자산 버전 갱신. C0011 Vercel production READY 확인. 새 CI/배포 검증 대기, 브라우저 로그인 및 실제 동기화 미검증. 보안/API/실데이터 정책 변화 없음. 이전 기록 보존.


## C0013 / v0.1.12 — PC→웹 최소 연동 검증
2026-12-08 21:00 KST | 기준 32a690b0f1af3d363ff7a861faed2a948c9a03b7. 사용자 요청: 화면 추가보다 로컬과 실제 연결 먼저 확인. 현재 공유 개발 Redis에 실제 고객자료 금지 정책 유지. 인증된 초기 사이트 관리자만 별도 POST /api/v1/sync-test (기존 실자료 snapshots 503 유지), 허용된 schema/service_mask/최대 100개 날짜·청소종류·상태만 수신, 자유 텍스트/건물명/주소/호실/계약/메모/사진 금지. 서버 고정 테스트 건물 및 수신시각, 기존 접두사 별도 키 7일 TTL, 최대 분당 10회, Origin/세션/메서드 검증. 기존 브라우저는 업무 수정 없음, 테스트 API는 관리자 테스트 전용 예외(정식 기기 인증/실자료 전송 아님). 테스트 건물 카드와 청소 일정만 표시, 가상 데이터와 구분. 동일한 인증과 서버 저장을 통과한 실제 PC 전송 여부를 확인하기 위한 단일 테스트 자료이며 공유 DB 전체 덮어쓰기/실자료 자동동기화 아님. PC는 이름이 정확히 '연동 테스트 건물'인 사용자 작성 가상 건물만 수동 전송. 실제 건물 연동은 독립 저장소, 기기 인증, 역할별 인가, 변경 리비전, 보안 확인 후 별도 구현. 기존 고객 조회 원칙 유지. CI/실기기 확인 전. C0012 CI 성공 및 Vercel READY 확인.


## P0071 / C0014 — AWS 무료 범위 및 독립 운영 저장소 검토 (기록 전용)
2026-12-08 21:20 KST | 기준 PC 876a7b296dca74b360866f28fbe539d97aece694 / alpha.53 DB v9, 웹 87d4d911db00f6a09270495ca5d8b437fbb69ea6 / v0.1.12. 사용자 문의: 다른 방법 마련 필요 여부, AWS 무료 범위. P0070/C0013 실제 PC→웹 가상 일정 수신 경로 유지, 공유 Redis 실제 고객자료 금지. C0013 CI 48055815046 success 및 Vercel production READY 확인. AWS 신규 가입 100 USD+조건부 최대 100 USD 크레딧, 무료 플랜 최대 6개월 또는 크레딧 소진까지(신규 자격/계정별 확인). 지속 무료량과 구분: Cognito Lite/Essentials 직접 로그인 월 10,000 MAU(추가 기능/SMS 등 별도), DynamoDB Standard 25GB 및 프로비저닝 25 RCU/25 WCU(온디맨드 요청 무료 가정 금지), Lambda 월 100만 요청/400,000 GB-s, API Gateway HTTP API 기간제 혜택 또는 크레딧(영구 무료 아님), S3 저장/요청 별도 종량제, 인터넷 송신 합산 100GB/월 무료 조건. CloudFront 종량제 무료량 월 1TB/1천만 요청; 별도 flat-rate Free 월 100GB/100만 요청, S3 5GB 저장 크레딧, AWS Paid 계정 필요, 두 요금제를 합산 가정하지 않음. Vercel Hobby는 개인 비상업용이며 실제 관리업 운영에는 요금제 전환 또는 AWS 등으로 이전 필요. Supabase 무료 500MB DB/1GB 파일, 비활성 중지 제한 대안. 권장 후보: 서울 리전 Cognito + API Gateway HTTP + Lambda + DynamoDB, S3 비공개(허용 사진/암호화 백업만), 웹 정적 파일 CloudFront+S3 후보. 개발 동안 기존 Vercel 테스트 유지, 정식 데이터 서버 분리 후 운영 웹 호스팅 결정. EC2/RDS/NAT 상시 비용 지양. 3PC 24시간 10분 주기 12,960회/월(30일, 1호출/회 가정), 30분 4,320회, 실제 API 호출 수는 달라짐. 예산 추정용 S3 0.025 USD/GB-month 가정 10GB 0.25 USD, 100GB 2.50 USD(요청/세금/백업/전송/버전/기타 서비스 별도). 월 1~5 USD 초기 목표는 가정, 무료 보장 아님. AWS Budgets 1/5/10 USD 알림 후보, 강제 과금 중지 아님. 실제 AWS 계정 자격, 서울 리전 세부 단가, 백업/인증/보안/상용 서비스 조건 확인 전 인프라 생성하지 않음. P0066~68의 PC 편집·웹 조회/지정 완료, 계정/건물별 권한, 변경 리비전, 원본 계약 로컬 전용 보존. 코드/DB/버전/인프라/계정/결제 변경 없음, 테스트 미실행. 
공식 참고: https://aws.amazon.com/free/ ; https://aws.amazon.com/free/free-tier-faqs/ ; https://aws.amazon.com/cognito/pricing/ ; https://aws.amazon.com/dynamodb/pricing/ ; https://aws.amazon.com/lambda/pricing/ ; https://aws.amazon.com/api-gateway/pricing/ ; https://aws.amazon.com/s3/pricing/ ; https://aws.amazon.com/cloudfront/pricing/ ; https://aws.amazon.com/cloudfront/faqs/ ; https://docs.aws.amazon.com/PricingPlanManager/latest/UserGuide/plans.html ; https://aws.amazon.com/aws-cost-management/aws-budgets/faqs/ ; https://vercel.com/docs/plans/hobby ; https://supabase.com/pricing . 


## C0015 — AWS 단일 운영 기반 및 월 $10 목표 검토
2026-12-08 21:25 KST | 기준 02b96a3ccc6e7e21f81e32aee7a64dd00fdd137a. 사용자 방향: AWS 사용 시 Vercel 별도 유지 불필요, 이미지 업로드 제외 시 월 $10 이내 운영 가능성 확인. AWS 단일 운영 후보(서울 리전 API Gateway HTTP/Lambda/DynamoDB/Cognito, 비공개 S3 정적 사이트+CloudFront), Vercel은 AWS 배포/인증/PC 전송/권한 검증 및 전환 완료 후 종료 검토, 현재 삭제/해지 금지. 월 $10은 세전 운영비 목표이지 보장/하드캡 아님; 카드 등록과 유료 계정 전환 구분, 무료 크레딧 종료 후 요금도 고려. 기존 3PC 10분 12,960회/월(1회당 1요청 가정), 30분 4,320회; 실제 요청 수/DB 작업 수/로그/백업/인증 부가 비용에 따라 달라짐. 이미지 및 원본 계약 로컬 보관 우선, 클라우드 허용 데이터 최소화. DynamoDB Standard 25GB 및 프로비저닝 25 RCU/WCU, Cognito Lite/Essentials 일반 로그인 10,000 MAU, CloudFront 무료 플랜 100GB/100만 요청 조건 확인; HTTP API 무료 혜택 기간제. 비용 알림 $1/$5/$10, 요청 제한/로그 보존/최소 권한, EC2/RDS/NAT 등 상시 비용 회피. 공식 참고 https://aws.amazon.com/dynamodb/pricing/ https://aws.amazon.com/cognito/pricing/ https://aws.amazon.com/api-gateway/pricing/ https://docs.aws.amazon.com/PricingPlanManager/latest/UserGuide/plans.html https://docs.aws.amazon.com/cost-management/latest/userguide/budgets-managing-costs.html . P0071/C0014 보충, AWS 생성/결제/코드/DB/배포 설정 변경 없음, 테스트 없음. 기존 기록 보존.


## C0016 — AWS Spend Limits 및 긴급 차단 검토
2026-12-08 21:25 KST 이후 논의 | 기준 99add21dcec67ea5f34f41c0f905faf2effee93a. 사용자 방향: 이상 과금 알림 즉시 차단, AWS 자체 지출 잠금 확인. 2026-09-16 AWS 신규 프로젝트 환경 Spend Limits 발표: 지원되는 Paid plan 프로젝트별 세전 지출 상한, 크레딧 제외, 50/75/90% 알림, 한도 도달 시 프로젝트 중지, 한도 상향 후 재활성화(일부 리소스 수동 재시작), 90일 미조치 시 프로젝트 데이터 영구 삭제 위험. 공식 발표 시작 한도 $20/월, 실제 가입 화면/지원 여부/리전 및 서비스 호환성 확인 전 확정 금지. 일반 계정 AWS Budgets 알림/Actions는 하드캡 아님, IAM/SCP 또는 EC2/RDS 중지 등 제한된 조치. 월 $10 실제 운영 목표 유지, 가능하면 $20 지출 상한 안전망과 $1/$5/$8/$10 알림 병행, API throttling/Lambda 동시성 제한 및 수동 긴급 차단 후보. 데이터 삭제/계정 폐쇄 금지, PC 로컬 저장 및 전송 대기열 보존, 차단 중 웹 중단 허용, 백업 검증. 공식 참고 https://aws.amazon.com/blogs/aws/aws-reimagines-the-getting-started-experience/ https://docs.aws.amazon.com/accounts/latest/reference/create-spend-limit.html https://docs.aws.amazon.com/cost-management/latest/userguide/budgets-controls.html . 계정/결제/인프라 변경 없음, 문서 전용, 실제 테스트 없음. 기존 기록 보존.


## C0017 — AWS 가입 시작 및 통합 현황 체크포인트
2026-12-08 KST (21:25 이후) | 기준 c4ba6e4fc19f6aef8050dcc5663a03edbb42548c. 사용자 요청: 지금까지 상황 전체 누적 기록, AWS 가입부터 단계별 안내. PC alpha.53 P0070 소스, 고객 웹 v0.1.12 C0013 배포/CI 성공(실제 PC 전송 검증 별도). 관리 유형 위탁=전체, 임대=임대/계약 일정, 청소=청소, 복합=임대/청소/계약 일정; 비활성 자료 보존. 3종 계정 및 건물별 권한, 일반 편집은 PC 전용, 웹 조회 및 지정 완료 이벤트만, 고객 조회 전용, 10/30분 또는 수동 동기화 목표, 버전/충돌/멱등 관리, 로컬 원본 계약 PDF 및 민감자료 서버 금지. P0070/C0013 개발용 공유 Redis에서 가상 일정만 수동 송신, 정식 데이터 연동/다중 계정/자동 동기화/웹 완료 미구현. AWS 단일 운영으로 이전 검토(매물관리도 공통 인증 기반, 제품간 업무 데이터 분리), Vercel 정상 전환 검증 전 유지 및 삭제 금지. 월 $10 운영 목표, 예산 알림/요청 제한/수동 긴급 차단/백업, 상시 EC2/RDS/NAT 회피. 중요 신규 확인 및 P0073/C0016 보충: AWS 신규 간편 가입은 Builder ID 기반 프로젝트와 Paid plan Spend Limits(최소 $20 또는 예상 비용 중 높은 값) 지원, 그러나 가입 시 지역 자동 지정, 현재 Ohio/Stockholm/Sydney만 지원. 서울 리전 및 국내 데이터 보관 우선 목표와 충돌. 서울 리전을 선택하려면 Advanced 가입 권장 후보, 일반 Budgets 알림/Actions는 하드캡 아님. 간편 가입 선택 전 데이터 국외 이전/지역·서비스 제한 및 실제 정책 검토, 실제 개인정보 전송 금지. 무료 가입 자격 있으면 우선 Free plan 실험 후 유료 전환 여부 결정, 자동 전환 조건 확인. AWS 공식 가입 https://aws.amazon.com/ko/free/ ; 가입 옵션 https://docs.aws.amazon.com/accounts/latest/reference/sign-up-for-aws.html ; 지역 https://docs.aws.amazon.com/accounts/latest/reference/project-regions.html ; Advanced https://docs.aws.amazon.com/accounts/latest/reference/getting-started.html ; 지출 상한 https://docs.aws.amazon.com/accounts/latest/reference/create-spend-limit.html . 절차: 가입 화면 확인 → 계정/연락/결제 본인 입력 → MFA 및 무료 지원 → 예산/차단 설정 → 리전 및 서비스 확인 → 독립 테스트 인프라 → 기기 인증/인가/허용 필드/동기화 검증 → 웹 이전 → Vercel 종료 검토. 카드/비밀번호/OTP/키/개인자료 Git 및 채팅 금지. 사용자 가입 완료/리전/플랜 미확인, 인프라·결제·코드·DB 변경 없음, 문서 전용 테스트 없음. 이전 이력 보존.


## C0018 — AWS 가입 화면 확인 및 Agent Toolkit 연결 검토
2026-12-08 21:43 KST | 기준 b8c8821468d570b1f7229c5a1f57ee4cdc83fec6. 사용자 AWS 가입 후 제공된 환영/Agent Toolkit 설정 화면과 공식 setup.md 확인. 새로운 AWS 경험, 자동 지정 ap-southeast-2(시드니) 확인. 서울 ap-northeast-2 계획과 불일치, 실제 고객 데이터/유료 리소스 생성 전 리전 확정 필요. 신규 간편 계정의 Advanced 활성화 경로 AWS Settings > Projects > Actions > Explore advanced features 확인. 활성화는 비가역적이며 기존 프로젝트 Spend Limits 안전망 상실 가능, 비용/지역 설정 재검토 후 사용자 결정; 현재 활성화 및 리전 변경하지 않음. CLI 설정 region 변경만으로 계정 리전 제한 해제 불가. 공식 Agent Toolkit은 사용자 PC에서 AWS CLI v2 및 브라우저 aws login, aws sts get-caller-identity, aws configure agent-toolkit, Codex 등 지원 에이전트 MCP/skills 연결 및 재시작. 이 채팅은 사용자 PC/직접 AWS MCP 연결이 없으므로 원격 설치/인증 완료 주장 금지. GitHub OIDC 최소 권한 배포 경로도 후보 유지. 계정번호/자격증명/토큰 미수집, 실제 AWS 리소스 생성·설치·인증·결제 변경 없음. 공식 참조 https://raw.githubusercontent.com/aws/agent-toolkit-for-aws/refs/heads/main/setup-instructions/setup.md ; https://docs.aws.amazon.com/agent-toolkit/latest/userguide/quick-start.html ; https://docs.aws.amazon.com/accounts/latest/reference/project-regions.html ; https://docs.aws.amazon.com/accounts/latest/reference/activate-advanced-features.html . 문서 전용, 이전 기록 보존.


## C0019 — AWS 가입 완료 화면 및 무료 검증 우선 제안
2026-12-08 22:04 KST 이후 | 기준 0deb0e4076373f85ce9501b7bb4487fd51b3e154. 사용자 화면상 Idea Incubator 기본 프로젝트 Active, 무료 크레딧 $100, 잔여 183일(2027-06-08), 신규 AWS 경험 시드니. 고급 기능 활성화 전 유료 전환 필요 및 비가역 안내 확인. 업그레이드 1/3 단계 월 지출 한도 최소 $20(월 기본료 아님) 확인. 업그레이드 완료 여부 미확인. 최신 안내: 업그레이드 최종 확정 전 종료하고 무료 플랜 유지 권장, 기존 프로젝트에서 가상 자료만 사용하여 Agent Toolkit/CLI 및 Lambda·DynamoDB 검증, 추가 크레딧 조건 확인. 실제 고객 자료 투입 전에 서울 리전·고급 기능·비용 제어 결정. 실제 AWS 리소스 생성, 결제 변경, 에이전트 연결 미실행. 사용자 최종 운영 선택 전 제안이며 이전 기록 보존. 공식 참고 https://docs.aws.amazon.com/accounts/latest/reference/sign-in-new.html ; https://docs.aws.amazon.com/accounts/latest/reference/activate-advanced-features.html ; https://docs.aws.amazon.com/accounts/latest/reference/create-spend-limit.html .


## C0020 — AWS CLI 및 Agent Toolkit 실제 설치 안내
2026-12-08 KST (22:04 이후) | 기준 018a5fc13b2dfb17e6949e66df13e44327960a5e. 사용자 화면에서 무료 플랜 $100 잔액, 183일, 청구 $0 및 기존 프로젝트 이름 JejuZipsa 변경 성공 확인. 새 AWS 경험 ap-southeast-2, 실고객 자료 사용 금지 유지. 공식 setup.md 원문 재확인: Windows PowerShell AWS CLI v2 설치, aws --version, aws configure set region ap-southeast-2, aws login --region ap-southeast-2, aws sts get-caller-identity; Toolkit 설치 및 카탈로그 검증은 사용자 기본 리전과 달리 공식 지침상 us-east-1 사용(aws configure agent-toolkit --region us-east-1; aws agent-toolkit list-available-skills --region us-east-1). 브라우저 본인 인증, 인증 12시간 및 최대 90일 갱신 가능. Codex 로컬 에이전트에서 설치/재시작 및 프로젝트 AGENTS.md 기존 지침 보존하여 공식 규칙 검토 후 병합 필요. 이 채팅의 실행 환경은 사용자 PC가 아니고 직접 AWS 인증/CLI 연결 없음. 설치/로그인/권한 확인은 사용자 PC에서 수행해야 함. 카드/계정 식별자/비밀번호/토큰 Git 미기록. 유료 전환, AWS 리소스 생성, 코드/DB 변경 없음, 테스트 미실행. 공식 참조 https://raw.githubusercontent.com/aws/agent-toolkit-for-aws/refs/heads/main/setup-instructions/setup.md .


## C0021 — Windows Codex AWS MCP 프로토콜 호환 장애
2026-12-08 22:43:47 KST | 기준 6c05fe48f4c6778989bcfae5a10b7dd81fa097ed. AWS CLI 임시 인증 및 STS 확인 성공, Codex v0.174.0 및 기본 샌드박스 설치 성공, AWS 스킬 28개 설치 성공. 사용자는 Claude Code 미사용, Codex만 목표. AWS Toolkit 자동 MCP 등록 WinError 2 발생; uvx 기반 수동 등록은 성공했으나 실제 연결 JSON-RPC -32022: 서버 2026-07-28, 클라이언트 2025-06-18 initialize 불일치. 해결 시도(미검증): Codex 종료, codex features enable mcp_2026_07_28, codex mcp remove aws-mcp, codex mcp add aws-mcp --env CODEX_MCP_PROTOCOL_VERSION=2026-07-28 -- uvx mcp-proxy-for-aws@latest https://aws-mcp.us-east-1.api.aws/mcp --metadata AWS_REGION=ap-southeast-2, Codex 재시작 /mcp 확인. 공식 Codex 소스 https://github.com/openai/codex/blob/main/codex-rs/codex-mcp/src/server.rs 및 https://github.com/openai/codex/blob/main/scripts/mcp_conformance/run_codex_compliance.py 참고. 실제 사용자 PC 연결 성공 아직 미확인. 실패 시 AWS CLI 읽기 전용으로 우회 가능. 무료 플랜 유지, 실데이터 금지, 리소스 생성/변경 및 요금제 변경 없음, 계정 식별자 및 인증정보 기록 제외. 기존 코드/DB 수정 없음.


## C0022 — Codex AWS MCP 연결 성공 확인
2026-12-08 22:45:54 KST | 기준 725d15828ee7050d6958c1c006963bc40e98d0cd. 사용자 제공 Codex /mcp 화면에서 aws-mcp: connected (8 tools) 확인. 직전 C0021의 프로토콜 호환 설정 안내 후 연결 성공 확인. 개별 명령 실행 결과는 사용자 화면에 없으므로 정확한 적용 명령은 별도 검증하지 않음. 다음 검증은 AWS MCP를 통한 인증, ap-southeast-2 Lambda/DynamoDB/S3 목록 및 비용의 읽기 전용 조회, CLI 결과와 구분. 연결 성공은 실제 AWS API 호출 성공과 별개. 무료 플랜 유지, 실고객 데이터 금지, 생성·수정·삭제·플랜 변경 금지. 웹 채팅 자체에 AWS 권한 연결되지 않음. 코드/DB 변경 및 테스트 실행 없음. 참고 https://raw.githubusercontent.com/aws/agent-toolkit-for-aws/refs/heads/main/setup-instructions/setup.md .


## C0023 — AWS MCP 실조회 검증 및 비용 통제 준비
2026-12-08 22:56:17 KST | 기준 529681aaddbbd7cd2a07d5cf9e3af2a1ff23d53e. 사용자 제공 Codex 조회 결과(22:47 KST)에서 AWS MCP 직접 API 호출 성공, CLI는 설치 확인만. AccountFullAccessRole 임시 인증, 기본 ap-southeast-2. FREE/ACTIVE, 잔여 크레딧 100 USD, 만료 예정 2027-06-08 21:42 KST, 12월 1~8일 계정 Cost Explorer 잠정 0 USD. 시드니 Lambda/DynamoDB/EC2/RDS/API Gateway/CloudFormation/CloudWatch 로그/Amplify 각 0, 계정 S3 범용 버킷 0, 글로벌 CloudFront 0. Resource Explorer 인덱스 없음으로 전체 리소스 및 프로젝트 귀속 비용 미검증. 다음: 무료 플랜 유지, AWS Budgets 지원 및 기존 예산 읽기 전용 확인, 월 10 USD 목표 실제 1/5/8/10 및 예상 10 USD 알림, 크레딧 제외 사용 비용 기준 검토, 비용/자동 중단/IAM/OIDC 제한 확인. AWS Budgets 알림 지연 가능, 강제 차단 아님; Spend Limit 유료 플랜 전용. 예산/리소스 생성 및 권한 변경은 아직 승인/실행 없음. 고급 기능 활성화/유료 전환/실고객 데이터 금지. 계정 식별자 및 인증정보 기록 제외. 공식 참조 https://docs.aws.amazon.com/cost-management/latest/userguide/budgets-managing-costs.html 및 https://docs.aws.amazon.com/accounts/latest/reference/create-spend-limit.html . 코드/DB 변경 및 테스트 실행 없음.

## C0024 — AWS Budgets 및 IAM OIDC 읽기 전용 검증
2026-12-08 23:02 KST (제공 화면 파일명 시각 기준) | 기준 b14f532df0f8924451dd056b94c656bc9958d9d4 / v0.1.12. 사용자 제공 Codex AWS MCP 결과: FREE/ACTIVE, 잔여 크레딧 100 USD, 만료 예정 2027-06-08 21:42 KST. DescribeBudgets 성공 0개, DescribeBudgetActionsForAccount 성공 0개, ListOpenIDConnectProviders 성공 0개. AWS CLI 미사용. 기존 비용 예산/자동 조치/OIDC 공급자 없음 확인; 쓰기 권한 또는 생성 가능 여부는 미검증. 적용 제안: JejuZipsa-Monthly-Budget, 월 반복 고정 10 USD, 계정 전체/리전 필터 없음, Unblended costs 및 IncludeCredit=false, 실제 비용 1/5/8/10 USD와 월말 예상 10 USD 초과 시 이메일 알림(ABSOLUTE_VALUE, GREATER_THAN), 수신 주소는 사용자 PC에서 확인 및 입력하고 Git 제외. Always Free 자체 무료 사용량은 비용에 반영되지 않음. 신규 계정 예측 데이터 부족 및 청구 집계 지연 가능. 모니터링/이메일 무료, 자동 조치 미설정, 예산은 하드캡 아님. 무료 플랜에서 Spend Limit 사용 불가라는 Codex 확인 기록; OIDC 공급자/역할 생성 허용 여부는 아직 미검증. 다음 단계는 사용자 승인 후 해당 예산 1개만 생성하고 DescribeBudget/DescribeNotificationsForBudget/DescribeSubscribersForNotification으로 재조회; 기존 예산 발견 시 중복 생성 금지. 그 후 GitHub OIDC 최소 권한과 테스트 인프라 검토. FREE 유지, 유료 전환/고급 기능/리소스 생성/권한 변경/실고객 데이터 금지. 본 기록은 문서 전용, 코드/DB/버전 변경 및 AWS 쓰기 실행 없음. 공개 Git에 계정 식별자, 이메일, 스크린샷 원본, 자격증명 제외. 공식 재확인: https://docs.aws.amazon.com/cost-management/latest/userguide/create-cost-budget.html ; https://docs.aws.amazon.com/aws-cost-management/latest/APIReference/API_budgets_CostTypes.html ; https://docs.aws.amazon.com/aws-cost-management/latest/APIReference/API_budgets_Notification.html ; https://aws.amazon.com/aws-cost-management/aws-budgets/pricing/ . 기존 기록 보존.
