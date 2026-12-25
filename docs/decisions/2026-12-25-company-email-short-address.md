# 회사 대표 이메일 주소 변경 제안
- 기록 시각: 2026-12-25T03:46:51.850Z (UTC)
- 기존 jejuzipsa@jejuzipsa.kr 대신 zipsa@jejuzipsa.kr 사용 제안. 사용자 최종 확정 전.
- 기존 Gmail 수신 연동 및 SMTP 발신 주소 유지 계획. 도메인 DNS의 MX, SPF, DKIM, DMARC 확인 및 웹 서비스 레코드 보존.
- 이메일 개설 및 DNS 변경은 아직 미실시.

## 2026-12-25 12:55:43 KST — 대표 이메일 확정 및 공개 DNS 검수
- 사용자 명시 확정: zipsa@jejuzipsa.kr, 기존 Gmail 연결, 무료/저비용 우선, 유료 결제 전 승인. 연결 Gmail 계정 확인(개인 주소/자격증명 Git 미기록).
- 공개 DNS read-only workflow 51720393655: AWS Route 53 NS 4개, A/AAAA 정상, MX·SPF ENODATA, _dmarc TXT ENOTFOUND. DKIM은 발신 업체가 제공할 selector 미발급 상태로 확인 불가. Route 53 private hosted-zone 목록·실제 설정 권한은 AWS 콘솔 HTTP 403, 현 환경 AWS CLI 미설치로 미확인. DNS 변경 없음, 기존 사이트 레코드 유지.
- 무료 수신 ImprovMX(500건/일, SMTP 0), 무료 발신 SMTP2GO(1,000건/월, 200건/일; 가입시 회사 이메일 필요, 수신부터 연결 후 가입). 대안 AWS SES 사용량 과금(별도 승인 및 생산 접근 확인), ImprovMX 유료 SMTP(별도 승인). Gmail Send-as 외부 SMTP 지원 유지 확인. 참고: https://www.improvmx.com/pricing/ ; https://improvmx.com/guides/generic-dns-configuration/ ; https://www.smtp2go.com/pricing/ ; https://support.smtp2go.com/hc/en-gb/articles/12922807451289-Migrating-to-SMTP2GO-FAQ ; https://support.google.com/mail/answer/22370 ; https://support.google.com/mail/answer/17101213 .
- 권장 무료 경로: 수신 공급사에서 alias 생성·전달 주소 검증 → Route 53 정확한 MX/TXT 추가(SPF 단일 레코드 유지, 기존 A/AAAA/NS/CNAME 유지) → SMTP2GO 가입 및 업체 발급 DKIM/Return-Path CNAME 검증 → DMARC p=none 초기 모니터링 후 강화 → Gmail Send-as/회신 주소 검증, 외부 송수신 및 SPF/DKIM/DMARC 확인. 실제 계정 생성, DNS 추가, SMTP/Gmail 연동 및 송수신은 미완료. 유료 결제 없음.

## 2026-12-25 13:28 KST — ImprovMX 무료 수신 별칭 등록
- 사용자 계정 생성 후 로그인 성공. ImprovMX에서 jejuzipsa.kr 도메인과 zipsa@jejuzipsa.kr → 사용자 지정 Gmail 전달 별칭 등록 완료. 기본 자동 생성 wildcard(*)는 불필요한 주소 수신 방지를 위해 제거 후 단일 zipsa 별칭 확인. 개인 Gmail 주소 및 자격증명 미기록.
- ImprovMX DNS Records 화면에서 Route 53 nameserver 인식, MX 및 SPF 미등록 확인. 요구 레코드: apex MX 10 mx1.improvmx.com., 20 mx2.improvmx.com.; apex TXT v=spf1 include:spf.improvmx.com ~all. 참고 https://improvmx.com/guides/generic-dns-configuration/ .
- AWS DNS 변경은 아직 미실시(현 실행환경 CLI 없음, 앞선 콘솔 접근 403). 사용자의 기존 AWS 접근 가능 환경에서 메일 전용 레코드만 추가 예정; A/AAAA/NS/CNAME 및 기존 인증·권한 유지. DNS 검증, 실제 수신, SMTP 발신, DKIM, DMARC 및 Gmail Send-as는 대기. 유료 결제 없음.

## 2026-12-25 15:52 KST — 회사 이메일 실제 송수신 확인 (테스트 메일 시각 기준)
- 사용자의 직접 수신 테스트 성공 보고 및 AWS 권한 DNS의 ImprovMX MX 2건, Google Public DNS의 SPF 조회 확인. ImprovMX 화면에서 전달 기능 활성화 확인.
- 별도 SMTP2GO DNS 설정 기록: docs/decisions/2026-12-25-smtp2go-dns.md (커밋 9d4fb4e3c3ad079be3435bbf9f5831f76006271d). SMTP2GO 콘솔 Verified Senders에서 jejuzipsa.kr Verified, Tracking Enabled, CNAME 3건 일치 및 SSL 발급 확인.
- 사용자가 SMTP 전용 사용자 생성, Gmail 외부 SMTP(mail.smtp2go.com, TLS 587) 연결 및 발신 주소 인증 진행. 15:52 KST 외부 네이버 메일 수신 화면에서 발신 표시 제주집사 <zipsa@jejuzipsa.kr> 및 테스트 본문 확인. 개인 Gmail/테스트 수신 주소 및 비밀번호는 기록하지 않음.
- 실제 기본 송수신 검증 완료. DMARC 공개 DNS 재조회 및 수신 원문 Authentication-Results(SPF/DKIM/DMARC PASS 여부)는 미검증 상태로 별도 확인 필요. 유료 플랜 변경 또는 추가 DNS 변경 미실시.
