# C0093 — 아이디 대소문자 무시


## C0093 — 로그인 아이디 대소문자 무시 (검증 브랜치 / 0.1.33)
2026-12-11 12:42:08 KST | 기준 1a67d2217b568c6249bb0ec7360ea686e16f2da6. 사용자 요구: 로그인 아이디 대소문자 구분 제거. 웹·PC 로그인 입력 및 신규 회원 발급을 영문 소문자로 정규화, 비밀번호/OTP/기존 회원 편집 대상/계정 sub·기존 권한·동기화 연결은 그대로 유지. 기존 CloudFormation Pool은 UsernameConfiguration 미지정(API 기본 case-sensitive), 운영 실제 설정 및 계정 목록 미확인. AWS는 기존 풀의 설정 변경 불가: https://docs.aws.amazon.com/cognito/latest/developerguide/user-pool-case-sensitivity.html ; https://docs.aws.amazon.com/cognito-user-identity-pools/latest/APIReference/API_UsernameConfigurationType.html . 기존 계정에 대문자 또는 대소문자만 다른 충돌이 있으면 소문자 강제 적용은 잠금/다른 계정 인증 위험. 기존 풀/계정/권한 교체 금지. 검증 브랜치 fix/case-insensitive-login에서만 구현하고 main 배포 보류. 웹 scripts/check-username-inventory.py를 기존 운영 Pool에 대한 읽기 전용 AWS 권한으로 실행(계정명·키·비밀번호 출력 금지, 집계만 출력); 신규 발급 일시 중지 상태에서 전체 계정이 ASCII 소문자이고 충돌 없음 확인 후 웹 백엔드/웹 UI/PC 순서로 반영 및 테스트. 실패 시 기존 계정 보존 및 별도 정식 이관/인증 설계, 임의 계정 변경 금지. 기존 백엔드 CFN 크기 제한 테스트 유지. 실제 계정/인프라/DB 변경 없음. 새 모의 로그인/OTP/비밀번호 보존/회원 발급 테스트 추가. 브랜치 테스트 및 실사용 검증 미완료. 과거 이력 보존.

## C0093 검증 후속 — 2026-12-11 12:43 KST 이후
검증 브랜치 CI 48707897949 실패: tests/brand.test.mjs 기존 고정 0.1.32 문자열/정규식 3건 불일치. 0.1.33 기대값만 갱신, UI와 인증 로직 변경 없음. 재검증 대기, 운영 main 미배포, 계정 인벤토리 검사 미실행. https://github.com/jejuzipsa/jejuzipsa_client/actions/runs/48707897949
