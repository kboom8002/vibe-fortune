# 구현 지시서 · FWP04 · H-F1 prior 증분 검정 운영

## 읽을 것 (순서)
`AGENTS.md`(§2 Prime Directive, §4 금지) → `WORK_ORDER.md` → `workpacks/FWP04.md` → 해당 `docs/` → `contracts/vf/README.md` → `AGENTS_addendum.md`

## 먼저 할 일
구현 전에 **계획**을 올린다: 바꿀 파일 목록, 마이그레이션·계약 영향, 테스트 목록, 되돌리기. 승인 후 진행.

## 할 일
- `research.hf1_assignments` 주 단위 블록 무작위(T-F5), ContextTensor chart 특성 마스킹 경로.
- 고지 블라인드 UI·동의·철회.
- 분석 스크립트(혼합효과, ΔAIC·ΔR²) `tests/eval/hf1/`, 결과 리포트 양식(통과·실패 무관).
- PAP `evals/PAP_HF1.md` 동결(hash) 전 수집 금지.

## 범위 밖
가중 자동 변경

## 제약
- 만세 계산은 결정론 모듈, LLM은 해석·문구만. 자극 선택·수치 생성에 LLM 금지.
- 스테이징만. 운영 DB·배포·push·모집·유료 외부 호출 없음.
- 사람 좌표·출생 정보·차트 외부 직렬화 금지. research로 출생 정보 복사 금지.
- L1·llm 자극 처방 금지. 결정론·공포·진단·본질화 어휘 금지(`lint_terms.json`).

## 완료 증거 (PR 본문 + `reports/FWP04_REPORT.md`)
- 변경 파일·마이그레이션·계약 영향 / 요구 ID별 테스트 명령·환경·커밋·결과 / 거부 사례 / 미실행·차단 사유 / 화면 기록
문서만 만들었다면 완료로 표시하지 않는다.
