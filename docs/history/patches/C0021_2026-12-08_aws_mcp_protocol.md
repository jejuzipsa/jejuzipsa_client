# C0021


## C0021 — Windows Codex AWS MCP 프로토콜 호환 장애
2026-12-08 22:43:47 KST | 기준 6c05fe48f4c6778989bcfae5a10b7dd81fa097ed. AWS CLI 임시 인증 및 STS 확인 성공, Codex v0.174.0 및 기본 샌드박스 설치 성공, AWS 스킬 28개 설치 성공. 사용자는 Claude Code 미사용, Codex만 목표. AWS Toolkit 자동 MCP 등록 WinError 2 발생; uvx 기반 수동 등록은 성공했으나 실제 연결 JSON-RPC -32022: 서버 2026-07-28, 클라이언트 2025-06-18 initialize 불일치. 해결 시도(미검증): Codex 종료, codex features enable mcp_2026_07_28, codex mcp remove aws-mcp, codex mcp add aws-mcp --env CODEX_MCP_PROTOCOL_VERSION=2026-07-28 -- uvx mcp-proxy-for-aws@latest https://aws-mcp.us-east-1.api.aws/mcp --metadata AWS_REGION=ap-southeast-2, Codex 재시작 /mcp 확인. 공식 Codex 소스 https://github.com/openai/codex/blob/main/codex-rs/codex-mcp/src/server.rs 및 https://github.com/openai/codex/blob/main/scripts/mcp_conformance/run_codex_compliance.py 참고. 실제 사용자 PC 연결 성공 아직 미확인. 실패 시 AWS CLI 읽기 전용으로 우회 가능. 무료 플랜 유지, 실데이터 금지, 리소스 생성/변경 및 요금제 변경 없음, 계정 식별자 및 인증정보 기록 제외. 기존 코드/DB 수정 없음.
