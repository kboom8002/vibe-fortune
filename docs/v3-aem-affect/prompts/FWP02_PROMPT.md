# 구현 지시서 · FWP02 · 레지스트리 감각 처방 + 확인 게이트

## 읽을 것 (순서)
`AGENTS.md`(§2 Prime Directive, §4 금지) → `WORK_ORDER.md` → `workpacks/FWP02.md` → 해당 `docs/` → `contracts/vf/README.md` → `AGENTS_addendum.md`

## 먼저 할 일
구현 전에 **계획**을 올린다: 바꿀 파일 목록, 마이그레이션·계약 영향, 테스트 목록, 되돌리기. 승인 후 진행.

## 할 일
- `tco-packs/vibe_state_pack.yaml` → v0.3(`target_delta` 선언, 이 세트 `tco-packs/vibe_state_pack.v0.3.yaml` 기준).
- `src/lib/tco/targetDelta.ts`(mode·warmthVsCompetence → Δ), `src/lib/tco/sensoryPrescription.ts`(레지스트리 클라이언트, 에너지, 하드 제약, 설명 템플릿).
- LangGraph: ActionPolicy 노드 뒤 `PrescriptionNode`(결정론) 삽입; LLM은 설명 다듬기 노드만, 계약·린터 실패 시 템플릿 원문 사용.
- `0012_prescriptions.sql`; `action-policy.schema.ts`에 `sensoryPrescriptionV2`(기존 필드 → legacyText).
- `prescription_events` 로깅·확인 게이트(T-F4), 하드 제약(T-F10), L2만(T-F3), LLM 호출 0(T-F11).
- H-F2 PAP 초안 `evals/PAP_HF2.md`.

## 범위 밖
효과 행렬

## 제약
- 만세 계산은 결정론 모듈, LLM은 해석·문구만. 자극 선택·수치 생성에 LLM 금지.
- 스테이징만. 운영 DB·배포·push·모집·유료 외부 호출 없음.
- 사람 좌표·출생 정보·차트 외부 직렬화 금지. research로 출생 정보 복사 금지.
- L1·llm 자극 처방 금지. 결정론·공포·진단·본질화 어휘 금지(`lint_terms.json`).

## 완료 증거 (PR 본문 + `reports/FWP02_REPORT.md`)
- 변경 파일·마이그레이션·계약 영향 / 요구 ID별 테스트 명령·환경·커밋·결과 / 거부 사례 / 미실행·차단 사유 / 화면 기록
문서만 만들었다면 완료로 표시하지 않는다.
