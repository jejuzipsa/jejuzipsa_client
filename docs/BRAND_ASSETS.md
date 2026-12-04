# 제주집사 브랜드 자산 — C0004
2026-12-04 KST 사용자 지정 자산 확정. 새로 캐릭터를 임의로 그리거나 명함 전체를 사용하지 않는다.

| 첨부 원본 | Git 웹용 자산 | 용도 |
| --- | --- | --- |
| 돌하르방 보타이 아이콘.webp (1230×1279) | public/assets/brand/dolhareubang-head.svg, public/favicon.svg, public/favicon.ico | 대표 아이콘, 헤더, 브라우저 탭 |
| 돌하루방.webp (511×811) | public/assets/brand/dolhareubang-main.svg | 기본 전신 대표 이미지, 카드 테두리 포함 |
| 제주 돌하르방 집사 아이콘.webp (992×1586) | public/assets/brand/dolhareubang-borderless.svg | 배경·외곽 테두리 없는 전신 이미지 |
| 3번의 테마 파생본 | public/assets/brand/dolhareubang.svg | 로그인 배경 전용, 제주 윤곽과 같은 색상/투명도 |

ICO: 16/32/48px, 1번 원본의 알파 채널 리샘플링 및 16단계 알파 팔레트. SVG는 3개 제공 원본의 알파 경계를 추적(400 단위, 윤곽 근사)한 파생 자산. 원본 WebP 바이트와 동일하지 않음. 첨부 파일 경로를 GitHub 연결에서 직접 전달하는 기능 부재로 원본 WebP는 이번 커밋에 미포함, 원본 그대로 별도 ZIP 보존. 원본 추가 시 public/assets/brand/originals/에 영문 파일명으로 보존, 기존 SVG 경로 유지. 개인 명함 및 QR/연락처, 워터마크 참고 이미지 제외.

원본 SHA-256:
- dolhareubang-head.webp: 47c12c3082a4d650438c7f7a3e5daac579220270cff2c11f23ed14c03d3fe387
- dolhareubang-main.webp: dc74bfdaed4f49f923f4f1a9e4430eaaeb245e6fe2f570a44b59debf68401f71
- dolhareubang-borderless.webp: eb4b7f689ef94cf1c97016fb9c91e58543f07696ca3bb743d0334472f0eca528

향후 디자인: 머리 아이콘은 전체 전신으로 대체 금지, 공식 기본 이미지와 테두리 없는 파생 사용 구분. 기존 로그인 문구 및 구조 보존. 색상 블루그레이 유지.

## C0005 / v0.1.4
2026-12-04 22:04 KST 사용자 요청: 로그인 소개 카드의 전신 돌하르방만 제거하고 제주도 윤곽 그래픽 단독 유지. 헤더 머리/보타이 및 파비콘, 등록된 전신 브랜드 SVG와 ICO 보존. 화면 노출 영문 브랜드/소개/로그인/대시보드/푸터 문구 전부 한글화, 예시 건물 명칭 및 체험 화면 문구 통일. 기존 제목·설명·카드 구성·회색 테마·제주 윤곽 크기(하단 57%)·반응형 및 인증 잠금 유지. 내부 코드/파일명/API 변경 없음. C0004 CI 47339262087 성공 확인. C0005 CI와 실제 Vercel 화면 검증 대기.
