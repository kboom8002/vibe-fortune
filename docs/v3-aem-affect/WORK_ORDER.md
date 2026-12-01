# 작업 지시서 · Vibe-Fortune v3-aem-affect

- 발주: 이상은 (㈜디지털미디어네트워크 대표) · 2026-11-06 · v0.1
- 대상 저장소: `vibe-fortune` · 문서 세트: `docs/v3-aem-affect/`
- 수행자: AI 페어코더 + 검토자(저자) + 연구 운영(PAP·동의). 작업팩 단위 PR.
- 구속 규칙: `AGENTS.md`(§2 만세 계산 결정론·LLM 해석만, §4 금지 행동, 문서 갱신 규칙) + `AGENTS_addendum.md`.

## 0. 하는 일
문서 세트를 읽고 → 작업팩별 계획 제시 → 승인된 작업팩만 스테이징에서 구현·검증 → 증거와 함께 PR. 연구 수집은 PAP 동결·동의 뒤에만.

## 1. 선행 조건
| 결정 | 기본값 | 미결 시 |
|---|---|---|
| D-F1 prior 가중↔H-F1 연동 | 연동 | FWP04 착수 금지 |
| D-F2 어휘 변경 | overload·recovery_pack | FWP00의 어휘 항목 보류(나머지 진행) |
| D-F3 기준선 수입 경로 | PRD-23 `state_baseline` | FWP01 수입 항목 보류 |
| D-F4 모달리티 1차 | 음악·향·차·좌석 | FWP02 착수 금지 |
| D-F5 효과 집계 공개 | k≥20 익명 | FWP03 환류 항목 보류 |
외부: 레지스트리(PRD-0) 스테이징 엔드포인트, VBTI M4 `derived.crosswalks` 첫 버전(없으면 항등 3축으로 시작).

## 2. 순서·게이트
```
FWP00 ──G-F0──▶ FWP01 ──G-F1──▶ FWP02 ──G-F2──▶ FWP03 ─┐
                                        └──▶ FWP04 ───┴──G-F3──▶ 운영(G-F4, 저자 승인)
```

## 3. 공통 절차
1. 계획 제시(Blast Radius·DDL·계약·테스트·되돌리기) → 승인.
2. 계약 먼저: JSON Schema + Zod 동기, `python3 -I contracts/vf/validate_vf.py` 통과, Zod 테스트 통과.
3. 테스트 먼저 실패 → 최소 구현 → 통과. manse goldset 회귀(T-F8) 매 PR.
4. 스테이징만. 운영은 G-F4 뒤 별도 지시.
5. 린터: `semgrep --config contracts/vf/semgrep.yml src/`, 노출 문구 `lint_terms.json`.
6. PR 본문: 요구 ID별 명령·환경·커밋·결과, 거부 사례, 미실행 사유. 문서만 바뀐 작업은 완료 아님.
7. `traceability/vf_requirements.csv` status 갱신; `docs/11_TRACEABILITY_MATRIX.md`에 FV-xxx 행 추가(기존 행 수정 금지).

## 4. 연구 운영(코드와 분리)
H-F2·H-F1·H-F3 PAP를 `evals/PAP_*.md`로 완성 → hash 기록 → 동의 문구 승인 → 수집. 결과는 통과·실패 무관 공개. H-F1 결과에 따른 prior 가중 변경은 **저자 결정 후** 별도 PR.

## 5. 브랜치·PR
`feat/v3-aem-affect-fwp00`…; 제목 `[v3-aem-affect] FWP0x · <목표>`; 리뷰 체크: 사람 좌표 직렬화 0, LLM 자극 선택 0, 금지 어휘 0, research 참조 0, 수치 출처.

## 6. 금지
운영 DB 변경·배포·push(지시 없이)·모집(PAP·동의 전)·데이터 삭제·LLM 만세 계산·LLM 자극 선택·사람 좌표 외부 전송·출생 정보 research 복사·결정론 문구.

## 7. 보고
`docs/v3-aem-affect/reports/FWPxx_REPORT.md`: 한 것 / 안 한 것·사유 / 테스트 표 / 다음 조건. 연구: `reports/HFx_STATUS.md`.

## 8. 완료 정의
G-F3 통과 + 보고 5편 + 추적표 전 항목 done/deferred + 운영 반영은 저자 결정으로 분리.
