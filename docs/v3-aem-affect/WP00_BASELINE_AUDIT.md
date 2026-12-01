# WP00 · 상태·처방·결과 기준선 실사 (AS-IS)

상태: 문서 실사 완료 (2026-11-06, 저장소 파일 기준) · DB 실측 미실행

## 1. 사람 상태가 있는 자리
| # | 자리 | 형식 | 비고 |
|---|---|---|---|
| 1 | `src/schemas/vibe-checkin.schema.ts`, `vibe_checkins`, `vibe_history`(0009) | valence·arousal·energy·focus·socialLoad 0~10, sleepHours, oneLineEvent | 축 버전·분포·불확실성 없음 |
| 2 | `profiles.rlhf_bias`(0005) | intensity_offset, risk_sensitivity, tone_preference, action_count_limit | 선호 보정, 좌표 아님 |
| 3 | `personal_context`(0006), `lifetime_fortune`(0007) | 맥락·차트 산출 | 출생 정보 민감 |
| 4 | `tco-packs/vibe_state_pack.yaml` | 상태 개념(high_arousal, low_energy, high_focus, high_social_load) → action/risk bias | 임계값·좌표 Δ 미선언 |

## 2. 처방·결과가 있는 자리
| 자리 | 형식 | 공백 |
|---|---|---|
| `ActionPolicy.sensoryPrescription {color, light, space, rhythm, ritual}` | LLM 자유 문자열(optional) | 자극 ID·좌표·측정 연결 없음 |
| `ActionPolicy.mode` Expansion/Consolidation/Cleanup/Recovery, `warmthVsCompetence` | enum | 목표 좌표 Δ 미선언 |
| `RiskVector` 10개념(`burnout` 포함) | 0~1 | 건강 어휘(09B §3와 긴장) |
| `run_receipts` 7필드, `forecast_feedbacks`(rating 1~5, tags) | 텍스트·점수 | 처방 자극과 묶이지 않음 |
| `forecast_history`(0008) | 산출 이력 | — |

## 3. 실측 항목 (FWP00, 읽기 전용, 스테이징)
| 항목 | 기록 |
|---|---|
| `vibe_checkins` 행 수, 사용자당 중위 빈도 | `[미실행]` |
| `action_policies`에서 `sensoryPrescription` 채움률(필드별) | `[미실행]` |
| `run_receipts`/`forecast_outputs` 비율(영수증 완료율 베이스라인) | `[미실행]` |
| `forecast_feedbacks` rating 분포 | `[미실행]` |
| `safety_events` 유형 분포 | `[미실행]` |
| 노출 문구에 `burnout`·`번아웃` 등장 횟수(`08A_OUTPUT_TEMPLATES`, prompts) | `[미실행]` |

## 4. 공백 → 요구
| 공백 | 요구 |
|---|---|
| 상태 좌표 비표준 | FV-001·002 |
| 사람 좌표 외부 노출 경계 없음 | FV-003 |
| 처방↔자극 미연결 | FV-020 |
| 결과↔처방 미연결 | FV-030 |
| prior 검정 설계 없음 | FV-040 |
| 건강 어휘 | FV-050 |
| 연구/제품 격리 없음 | FV-060 |

## 5. 유지 자산
만세 엔진·검증 프로토콜(04/04A)·goldset, LangGraph 워크플로(06/06A), Safety Gate(09/09A), 09B 금지 추론, PromptOps Registry(13), Traceability(11), Run-Receipt Recomposition(12), 기존 `docs/vbti_fortune_integration_analysis.md`(축 대응 가설).
