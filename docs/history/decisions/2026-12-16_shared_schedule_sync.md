# 2026-12-16 KST — 로컬·웹 통합 일정 양방향 연동 제안

사용자: 일정도 AWS에 저장하고 웹 입력 필요, 이어 웹에서 이미 추가/수정 가능함을 확인. 현 PC backend/services.py cleaning_schedule 및 backend/aws_desktop_sync.py building_summary.cleaning은 로컬 원본의 AWS 요약 투영, 웹 public/app.js work-calendar는 AWS 별도 events 레코드로 신규/수정 가능, PC 투영 일정은 웹에서 읽기 전용이며 웹 events의 PC 반영 미구현. 다음 설계: AWS 공용 일정 원본/안정 ID, 로컬 캐시 및 변경 큐, 리비전 충돌 보호, PC 기존 일정과 웹 기존 일정의 중복 없는 이관, 완료/취소/삭제 구분 및 반복 일정/호실 연결 유지, 건물별 권한과 내부 메모 공개 범위 검증, 양쪽 입력·수정·완료·취소 동기화. 로그인/탭 전환에서 증분 조회 및 상태바 사용, 오프라인 작업 보존. 현재는 요구/현황 기록만, alpha.116 실행 코드 및 실제 데이터/AWS 변경 없음. 기존 기록 보존.

기준: 5a2246316819d5a17148cd285203da9f5121de92
