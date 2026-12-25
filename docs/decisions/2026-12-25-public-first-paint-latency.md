# 공개 메인 첫 화면 폰트·사진 로딩 지연 확인

## 2026-12-25 20:48 KST — 사용자 관찰 및 원인 분석 (누적)
- 사용자 관찰: 메인 진입 시 제주 서체가 한 템포 늦게 적용되고 사진도 지연되어 나타남.
- 기준 main bcf322996df43ff7f7871dcfd2cddea4c93a4d1e 및 실제 원격 파일 SHA와 로컬 소스 일치 확인. public/style.css 의 @font-face는 font-display:swap이고 한라산체 WOFF2 658,768B + 제주고딕 353,628B, 두 폰트 모두 HTML preload 없음. 기본 서체 선표시 후 웹폰트 교체가 코드상 가능한 상태.
- scripts/build-test-page.mjs의 메인 배경 WebP preload 및 eager 이미지는 이미 적용(425,552B, 1920×1440). 그러나 public/test-page.js가 JS 실행 후 서비스 카드 DOM을 생성하고 public/test-page.css에서 카드 WebP를 CSS background-image로 지정하여 카드 사진 요청이 뒤늦게 시작되는 구조. 3개 카드 이미지 합계 198,348B. 기본 CloudFront 인프라 템플릿 infrastructure/website.json에 Cache-Control:no-store 강제 응답 및 캐싱 비활성 정책이 있어 반복 다운로드 가능성. 실제 운영 헤더/브라우저 네트워크 측정 전에는 캐시 영향을 확정하지 않음.
- 개선 제안(미구현): 공개 첫 화면에 필요한 두 폰트만 crossorigin preload, 한라산 상호에 한정된 서브셋 또는 벡터 타이포 검토(서체 이용조건 및 정확한 글리프 유지), 주요 카드 HTML 초기 렌더 또는 이미지 preload, PC·모바일 해상도별 WebP 검토, 버전 고정 공개 정적 자산에만 안전한 장기 캐시 검토. 인증·HTML·API·민감 데이터 캐시 정책과 디자인은 기존대로 유지. 과도한 preload 경쟁 피하기 위해 PC/모바일 cold/warm 및 홈 복귀 실제 네트워크/페인트 비교 후 적용.
- 로컬 Chromium 실행 파일 부재로 브라우저 실측 실패. 운영 사이트 네트워크/화면 지연 값은 미확인. 이번에는 원인 분석 및 개선 방향만 기록하며 공개 코드, AWS 환경, 인증 변경과 배포 없음.

## 2026-12-25 20:53 KST — 개선 구현 및 청소 소개 하단 삭제 (누적)
- 사용자 승인 및 첨부 화면 정정: 청소 소개 아래 임시 거실 이미지와 '깨끗한 공간의 일상' 문구 제거. 초기 청소 사진·네 가격표 버튼·기존 46 항목 유지. 비어 있는 숨김 확장 컨테이너와 스타일만 남김.
- 초기 HTML에 홈 3개 서비스 카드 렌더(기존 버튼의 문구·순서·사진·스타일 유지), JS는 이벤트만 등록. 스타일시트 앞 두 WOFF2 crossorigin preload 및 기존 hero + 3개 카드 정확 URL 선행 로드. 제주명조는 선행 로딩하지 않음. 폰트 원본 및 사진 바이트 보존 — 추가 S3 객체/IAM 권한 불필요. 기존 로그인/OTP/관리 접근 및 기존 보안 코드 미변경. 매우 느린 최초 방문에서 swap 가능성은 여전히 있음.
- 7개 정확한 공개 이미지/폰트에만 1시간 browser cache S3 메타데이터 설정, 인프라 템플릿 PublicStaticHeaders + 정확 경로 구성 (기존 보안 헤더 및 캐싱 비활성 edge 정책 유지; HTML/API no-store 유지). 기존 S3 배포 역할로 CloudFront 스택 변경 권한은 확인되지 않았고 자동 스택 변경 없음; 실제 헤더는 HTTPS 배포 로그로 점검. CloudFront no-store가 덮어쓰는 경우 승인된 관리자 스택 변경 필요. 새로운 요금제, 권한 확대, 고객 정보 처리 없음.
- 로컬 134/134, 생성 HTML 일치, JS 구문 검사 통과. AWS workflow에서 PC/모바일 CDP preload initiator 및 시각 리소스 타이밍, 하단 미표시 및 기존 회귀 검증, 라이브 공개 자산 업로드 전후 HTTPS timing/cache headers 기록 예정. 로컬 브라우저 실행 파일 부재로 실제 타이밍 현지 실측은 미완료.
