# 구현 지시서 · FWP00 · 정합 기반 · 계약 · 0010 · 어휘 · 격리 초안

## 읽을 것 (순서)
`AGENTS.md`(§2 Prime Directive, §4 금지) → `WORK_ORDER.md` → `workpacks/FWP00.md` → 해당 `docs/` → `contracts/vf/README.md` → `AGENTS_addendum.md`

## 먼저 할 일
구현 전에 **계획**을 올린다: 바꿀 파일 목록, 마이그레이션·계약 영향, 테스트 목록, 되돌리기. 승인 후 진행.

## 할 일
- `contracts/vf/schemas/*`를 저장소 `schemas/`(JSON)와 `src/schemas/`(Zod, `contracts/vf/zod/*.ts` 초안 기준)에 추가; `vibe-checkin.schema.ts`에 `axisSchemaVersion`·`formVersion`.
- `supabase/migrations/0010_axis_schema_version.sql` 작성(`db/0010` 기준), 스테이징 적용.
- `risk-vector.schema.ts` `burnout`→`overload`(별칭 1 릴리스), `tco-packs/recovery_health_pack.yaml`→`recovery_pack.yaml`, `08A_OUTPUT_TEMPLATES`·prompts 노출 문구 정리(D-F2 결정 후).
- `src/lib/safety/`에 `lint_terms.json` 적용; `contracts/vf/semgrep.yml` CI 추가.
- 응답 스냅샷 테스트 T-F2 골격(`person_states` 필드 0) — 테이블은 FWP01이지만 테스트는 지금 작성.
- WP00 §3 실측(스테이징 읽기 전용) 기록.

## 범위 밖
상태 추정 · 처방 · 실험

## 제약
- 만세 계산은 결정론 모듈, LLM은 해석·문구만. 자극 선택·수치 생성에 LLM 금지.
- 스테이징만. 운영 DB·배포·push·모집·유료 외부 호출 없음.
- 사람 좌표·출생 정보·차트 외부 직렬화 금지. research로 출생 정보 복사 금지.
- L1·llm 자극 처방 금지. 결정론·공포·진단·본질화 어휘 금지(`lint_terms.json`).

## 완료 증거 (PR 본문 + `reports/FWP00_REPORT.md`)
- 변경 파일·마이그레이션·계약 영향 / 요구 ID별 테스트 명령·환경·커밋·결과 / 거부 사례 / 미실행·차단 사유 / 화면 기록
문서만 만들었다면 완료로 표시하지 않는다.
