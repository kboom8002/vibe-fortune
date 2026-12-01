# Vibe-Fortune × AEM-Vibe OS × VBTI 결합 방안 v1.0
## 가치 극대화·과학화·정합화 계획

* **작성일:** 2026-11-06 · **작성:** ㈜디지털미디어네트워크 · **상태:** 검토용 초안(계획만, 코드·DB 변경 없음)
* **입력:** `vibe-fortune` 저장소(TCO-Vibe Fortune Coach v2) 현황, 백서 5.0, C-0 공통 계약, IP 패키지 6.1(제1호: 상태증강 이중 시간척도 칼만), PRD-MVA/0/13/16/17/23, 리빙랩 전환 문서 1·3, B2L 결합 계획 v1.0, 저장소 내 `docs/vbti_fortune_integration_analysis.md`
* **관계:** 이 문서는 B2L 결합 계획과 같은 층의 *저장소·데이터·실험 결합 계획*이다. 마스터 인덱스 §2.2에 "6. VF 결합 계획"으로 추가한다.

---

## 0. 한 장 요약

Vibe-Fortune(VF)은 AEM 체계가 **갖지 못한 두 가지**를 이미 가지고 있다: 매일 들어오는 **사람 상태 입력**(5축 체크인, `vibe_history`)과 행동 **결과 기록**(Run-Receipt 7필드, `forecast_feedbacks`). 반대로 VF의 `sensoryPrescription`(색·빛·공간·리듬·의식)은 자유 문자열이어서 **측정된 자극과 연결되지 않는다.** 결합의 요지는 "VF의 상태·결과 루프를 AEM 레지스트리의 측정된 자극에 연결해, 자극→사람 반응의 **실측 폐루프**를 만드는 것"이다.

| VF가 가진 것 | AEM이 가진 것 | 결합하면 |
|---|---|---|
| 5축 일일 체크인(상태) | 12축 공통 좌표, MVA 상태 추정 | 체크인 = MVA 빠른 상태 \(δV\); VBTI = 느린 기준 \(\bar V\) (특허 1호 구조 그대로) |
| `sensoryPrescription` 자유 문자열 | 레지스트리 L2 자극(음악·공간·향·차·좌석) | 처방 = 목표 좌표 → L2 자극 최근접 선택 + 확인 게이트 |
| Run-Receipt·피드백(결과) | 선택 제어·효과 행렬 B 학습 | 자극별 **사람 반응 효과** 데이터(업계에 없음) |
| 사주 prior(구조적 사전정보) | — | 좌표계 **밖**에 두고, 예측 기여를 사전 등록으로 **검정** |

**지키는 선:** 만세 계산은 결정론 모듈, LLM은 해석만(AGENTS §2) · 운세는 예언이 아닌 prior(README) · 금지 추론 목록(09B) · 사용자 데이터 RLS. 이 선은 백서 §14와 같다.

**첫 90일 실측 목표:** H-F2 "레지스트리 자극 처방 vs 자유 문자열 처방" A/B(1차 지표: Run-Receipt 완료율, 다음날 체크인 Δ) 와 H-F1 "사주 prior의 증분 예측력"(상태만 vs 상태+prior; 결과는 통과·실패 무관 공개). H-F1은 VF를 과학적으로 **반증 가능한 제품**으로 만드는 유일한 길이다.

---

## 1. 현황 진단 (저장소 기준)

### 1.1 자산
| 자산 | 위치 | 결합 역할 |
|---|---|---|
| 결정론 만세 엔진 + 검증 프로토콜(04/04A), goldset·manse 테스트 | `src/lib/manse`, `tests/manse`, `tests/goldset` | 그대로. prior 생성기 |
| VibeCheckIn 5축(valence·arousal·energy·focus·socialLoad 0~10, sleepHours, oneLineEvent) | `src/schemas/vibe-checkin`, `vibe_checkins`, `vibe_history`(0009) | **사람 상태층 입력** |
| ContextTensor → ConceptState → RiskVector(10 개념) → ActionPolicy(mode 4종, warmthVsCompetence, required/forbidden/deferred, `sensoryPrescription`) → ForecastOutput | `src/schemas/*`, `src/lib/tco`, `tco-packs/*.yaml`, LangGraph `src/lib/agent` | 정책 층. `sensoryPrescription`이 결합 지점 |
| Run-Receipt 7필드 + Recomposition(12) + forecast_feedbacks + `rlhf_bias` | `run_receipts`, `0004/0005`, `docs/12` | **행동 결과층(L5)** |
| Safety Gate(입·출력), `deterministicFortuneRisk`, 09B 금지 추론 목록, safety_events | `src/lib/safety`, `tests/safety` | 백서 §14 정합 |
| Eval Harness(09/09A), PromptOps Registry(13), Traceability(11) | `tests/eval`, `docs/13`, `docs/11` | 실험·PAP 자리 |
| 기존 VBTI 연계 분석 | `docs/vbti_fortune_integration_analysis.md` | 축 대응 가설·연구 지도 — 본 문서가 그 위에 **측정·격리·레지스트리**를 더함 |

### 1.2 공백
| 공백 | 현상 | 결과 |
|---|---|---|
| 상태 좌표 비표준 | 5축 0~10, `axisSchemaVersion`·분포 없음, VBTI/AEM과 변환 불가 | 상태 데이터가 다른 제품·연구와 합쳐지지 않음 |
| 처방이 측정과 분리 | `sensoryPrescription.color/light/space/rhythm/ritual`은 LLM 자유 문자열 | 효과 측정 불가, 상품 연결 없음 |
| 결과 데이터 미활용 | Run-Receipt·feedback이 `rlhf_bias`(강도·민감도 오프셋)에만 반영 | 자극 효과 학습 없음 |
| prior 검정 부재 | 사주 prior가 정책에 들어가지만 기여도를 측정하는 설계 없음 | "과학화" 주장이 불가능 |
| 위험 개념 어휘 | `burnout`, `recovery_health_pack` 명칭이 건강 추론으로 읽힐 수 있음(09B §3와 긴장) | 린터·IP D2(건강 추론 제거)와 충돌 |
| 연구/제품 분리 없음 | 실험·피드백·상태 이력이 한 스키마 | 격리 규칙 R1~R14 미적용 |

---

## 2. 결합 원칙

### 2.1 지키는 것
1. **만세 엔진 계산, LLM 해석** — 변경 없음.
2. **prior ≠ 좌표.** 사주·대운·일운은 정동 좌표계에 들어가지 않는다(B2L A-06·D-B4와 동일 결정). 좌표계는 측정 가능한 상태·자극만.
3. 09B 금지 추론 목록 + 백서 §14(본인 데이터만, 진단 없음, 자동 변경 없음, 확인 게이트).
4. 결정론적 예언·공포 조장·관계 조작 금지 → 린터 어휘표로 코드화.

### 2.2 바꾸는 것
1. 체크인 → **MVA 상태 입력**: 5축 원값 보존 + `axisSchemaVersion` + 상태층 crosswalk로 \(\hat V_u, Σ_u\) 추정. 분포 형식은 C-0 `VibeVector`(domainContext `person`, 외부 공개 금지).
2. 사람 상태 모델 → **이중 시간척도**: 느린 기준 \(\bar V\)(VBTI 4축·장기 평균), 빠른 편차 \(δV\)(일일 체크인). 상태증강 칼만 \([\bar V; δV]\), \(q_{slow} ≪ q_{fast}\) — IP 1호 명세 그대로 첫 **제품 적용 사례**가 된다.
3. `sensoryPrescription` → **목표 좌표 + 레지스트리 선택**: ActionPolicy `mode`별 설계 목표 Δ(L1 design value) → 현재 \(\hat V_u\) + Δ = 목표 → PRD-0 L2 자극 최근접 N → 확인 게이트 → 선택. 자유 문자열은 `legacyText`로 보존.
4. Run-Receipt → **효과 관측**: 처방 자극 ID · 다음 체크인 Δ · 영수증 완료를 묶어 효과 행렬 B(사용자별·자극별) 학습, 톰슨 샘플링으로 다음 처방 선택(선택 제어, 자동 변경 없음).
5. 위험 개념 명칭 → 운영 어휘로: `burnout`→`overload`, `recovery_health_pack`→`recovery_pack`, "건강" 문구 제거. 의미는 유지(과부하·회복 필요), 진단 함의만 제거.
6. 연구/제품 격리 → `research`(실험·PAP 데이터·효과 추정 원자료) / `derived`(k≥20 집계·효과 행렬 릴리스) / `product`(기존 테이블).

### 2.3 하지 않는 것
* 출생 정보·차트·개인 좌표의 외부 전송·공개(레지스트리에도 사람 좌표는 올라가지 않음).
* 사주 prior로 자극을 **직접** 고르는 것(prior → 정책 모드까지만, 자극 선택은 현재 상태 좌표만).
* VBTI 타입을 자극 선택에 쓰는 것(상태 기준 \(\bar V\)로만, 타입 라벨은 공변량).
* 2인(궁합·관계) 기능에서 비대칭 정보 — `relationship_signal_pack`은 본인 행동 정책까지만, 상대 추론 금지(현행 유지·린터 강화).

---

## 3. 가치 극대화 방안 (자산 층 × 가치, MECE)

| 자산 층 ↓ / 가치 → | ① 측정·진단 | ② 생성·제어 | ③ 매칭·연결 | ④ 발행·유입 |
|---|---|---|---|---|
| **사람 상태(동의)** | 3.1 이중 시간척도 상태 | — | 3.2 상태→자극 처방 | 금지 |
| **정책(ActionPolicy)** | 3.4 prior 증분 검정 | 3.2 목표 좌표 처방 | 3.3 PRD-16/17/1 연결 | — |
| **결과(Run-Receipt)** | 3.5 효과 행렬 B | 3.5 선택 제어 | — | 3.6 익명 집계 발행 |
| **자극(레지스트리)** | 레지스트리 L2(기존) | — | 3.2 | PRD-8 |

### 3.1 이중 시간척도 사람 상태 (MVA 어댑터)
* 입력: 체크인 5축(빠름), VBTI 4축 결과(느림, 동의 시 수입), Run-Receipt 텍스트는 **좌표에 쓰지 않음**(자기 보고 수치만).
* 모델: \(x_t=[\bar V_t; δV_t]\), 관측 \(z_t = H x_t + ε\), \(Q=\mathrm{diag}(q_{slow}I, q_{fast}I)\). 출력 \(\hat V_u = \bar V + δV\), \(Σ_u\).
* 가치: "오늘 상태"와 "평소 나"를 분리해 보여줌 — VF의 "운세는 입력값" 철학과 정확히 맞고, 09B "state, not destiny"의 수학적 표현.

### 3.2 레지스트리 기반 감각 처방 (핵심 결합)
```
ActionPolicy.mode ──▶ 목표 Δ (L1 design value, tco-packs에 선언)
   Recovery:      v2 −0.4, d2 +0.5, s2 −0.3
   Consolidation: s1 +0.4, d3 +0.2, v2 −0.2
   Expansion:     v2 +0.3, d1 +0.4, c3 +0.2
   Cleanup:       s1 +0.5, s2 −0.4
목표 V* = clip(V̂_u + Δ)  ──▶ PRD-0 최근접 L2 자극 (modality ∈ 음악·향·차·공간/좌석·조명 레시피)
   E_i = (V_i − V*)ᵀΛ(V_i − V*) + tr(Λ(Σ_i+Σ_u)) + 하드 제약(시간대·장소·예산·사용자 제외 목록)
   ──▶ 후보 3 + 축 단위 설명 ──▶ 확인 게이트(수용/거절/무응답=불변)
sensoryPrescription = { stimulusRefs[], targetVector(L1), explanation, legacyText }
```
* 자극이 없는 모달리티(예: 의식 ritual)는 자유 문자열 유지(`legacyText`), 좌표 없음으로 표기.
* 수치는 PageNumeric(레지스트리 릴리스 URI).

### 3.3 유입·상품 연결
| 연결 | 내용 | PRD |
|---|---|---|
| 좌석·공간 | "오늘 Recovery 모드 → 인증 좌석 중 d2↑ 좌석 2곳" | PRD-1, PRD-5 |
| 로컬 | "이 주말 상태에 맞는 장소" | PRD-16 |
| 구독 | 월간 크로스모달 큐레이션(음악·향·차) 처방 자동 편성 | PRD-17 |
| 지갑 | 상태 \(\hat V_u\)를 다른 서비스에 **사용자 동의로** 전달(광고 타게팅 금지) | PRD-23 |
VF는 매일 쓰는 앱이므로 레지스트리 자극의 **일일 수요 생성기**가 된다 — AEM 응용 중 유일한 데일리 루프.

### 3.4 사주 prior의 증분 검정 (과학화의 핵심)
* 질문: 정책 품질(영수증 완료율·다음날 Δ·만족도)을 예측할 때 **상태만** 모델 대비 **상태+prior** 모델이 유의하게 낫는가.
* 설계: 사용자 내 교차(prior on/off 기간 무작위, 사용자는 모름이 아니라 **고지된 블라인드**: "이번 주는 차트 반영/미반영 중 하나입니다"), 1차 지표 사전 등록.
* 해석 규칙: 유의 → prior 유지·가중 공개; 비유의 → prior를 "서사·의식 층"으로 명시 재배치하고 정책 가중 0(제품은 유지, 주장만 바뀜). **둘 다 공개.**
* 이것이 09B·AGENTS §4의 "결정론 금지"를 **측정 가능한 약속**으로 바꾼다.

### 3.5 효과 행렬 B와 선택 제어
* 관측: (자극 ref, 처방 시 \(\hat V_u\), 다음 체크인 \(\hat V_{u,t+1}\), 영수증 완료, 피드백) → 사용자별 \(B_u\): 자극→Δ상태 추정(베이지안, 사전 = 레지스트리 집단 효과).
* 선택: 톰슨 샘플링으로 후보 N 중 제시 순서 결정, **사용자가 고른다**(자동 적용 없음).
* 산출: `derived.effect_releases`(k≥20 익명 집계) — "자극 X는 Recovery 모드 사용자에게 평균 d2 +0.3(n=140)" — 레지스트리에 **효과 메타데이터**로 환류(사람 좌표 아님).

### 3.6 발행
사람 데이터는 발행 금지. 발행 가능한 것: 익명 효과 집계(k≥20), 처방 목표 Δ 설계값(L1), 자극 L2(레지스트리 측). PRD-8 가시성 질의에 "회복되는 음악/차/장소" 20개 추가.

---

## 4. VBTI 연계 방안

### 4.1 2층 모델 안에서의 위치
| 층 | VBTI | VF | 공유 방식 |
|---|---|---|---|
| 사람 상태 — 느린 \(\bar V\) | 4 양극축(24문항) | — | **사용자 동의 시 VF가 수입**(SSO/PRD-23 범위 `state_baseline`) |
| 사람 상태 — 빠른 \(δV\) | — | 5축 체크인 | VBTI에 보내지 않음 |
| 자극 좌표 | 리빙랩 L2 측정 | 소비(레지스트리 경유) | 레지스트리만 |
| 결과 | `reading_impact_sessions`(책 전후) | Run-Receipt·다음날 Δ | 각자 보유, 효과 집계만 derived 공유 |

### 4.2 상태층 crosswalk (리빙랩 전환 문서 1 §2 확장)
| VF 축 | 12축 가설 | VBTI 축 가설 | 추정 |
|---|---|---|---|
| valence | v1 | W↔K 일부 | H0 상태층 |
| arousal | v2 | C↔V | H0 상태층 |
| energy | v2 + d2(−) | C↔V | 회귀 |
| focus | d3 + s1 | G↔S | 회귀 |
| socialLoad | c3(−) | A↔O | 회귀 |
| sleepHours | 공변량(좌표 아님) | — | — |
변환 행렬은 VBTI `derived.crosswalks`에 버전 등록(M4 D03), VF는 조회만. 0~10 → [−1,1]은 `(x−5)/5` 표기 변환, 원값 보존.

### 4.3 데이터 흐름
```
VBTI 결과(4축, 동의)  ──SSO state_baseline──▶ VF  V̄ 초기화·주기 갱신
VF 체크인(5축) ──▶ VF 내부 MVA 어댑터 ──▶ V̂_u (VF 밖으로 나가지 않음)
VF 처방 ──▶ 레지스트리 L2 자극 조회(PRD-0)  ◀── VBTI 리빙랩 측정 릴리스
VF 효과 집계(k≥20) ──▶ derived.effect_releases ──▶ 레지스트리 효과 메타 / VBTI 연구 공변량
```

### 4.4 공동 실험 (사전 등록)
| ID | 가설 | 설계 | 1차 지표 | 통과 | 소유 |
|---|---|---|---|---|---|
| H-F1 | prior 증분 예측력 | 사용자 내 교차, 고지된 블라인드 | 영수증 완료율·다음날 Δ 예측 ΔAIC/ΔR² | 사전 등록 임계 | VF |
| H-F2 | 레지스트리 처방 > 자유 문자열 | 사용자 수준 A/B | 영수증 완료율, 다음날 \(δV\) 목표 방향 이동 | +15% 상대, d≥.3 | VF |
| H-F3 | 이중 시간척도 > 단일 상태 | 모델 비교(교차검증) | 다음 체크인 예측 오차 | 유의 감소 | VF·VBTI |
| H0-state | 상태층 crosswalk 안정성 | VBTI+VF 동의 사용자 n≥200 | 변환 R² | ≥.5 | VBTI M4 |
| H-F4 | 자극 효과 일반화 | VF 효과 집계 vs 리빙랩 L2 좌표 | 좌표 방향·효과 방향 일치율 | ≥70% | 공동 |

### 4.5 격리
VF에 `research/derived/product` 적용(M4 D05와 동일 틀). 출생 정보·차트는 product 전용, research로 **복사 금지**(가명 ID만). 효과 추정 원자료는 research, 릴리스는 derived.

---

## 5. 저장소 변경안 (계획 — 구현 지시 후 실행)

### 5.1 계약(Zod, `src/schemas/`)
| 계약 | 변경 |
|---|---|
| `vibe-checkin.schema.ts` | `axisSchemaVersion`, `formVersion` 추가; 원 5축 유지 |
| `person-state.schema.ts`(신규) | \(\hat V_u\): C-0 `VibeVector`와 동일 제약 + `vBar`, `deltaV`, `sigma`(대각), `domainContext:'person'`, `exportable:false` 고정 |
| `action-policy.schema.ts` | `sensoryPrescription` → `{ targetVector(L1), stimulusRefs[], explanation(RecommendationExplanation), legacyText? }`; 기존 5필드는 `legacyText`로 이관 |
| `prescription-event.schema.ts`(신규) | `shown/confirm/decline`, decline·shown에 `preferenceDelta` 금지 |
| `effect-observation.schema.ts`(신규) | `stimulusRef, vHatBefore, vHatAfter, receiptCompleted, feedbackRating, hoursBetween` |
| `risk-vector.schema.ts` | `burnout`→`overload`(별칭 유지 1 릴리스), 노출 문구 린터 |
| `tco-packs/vibe_state_pack.yaml` | 각 concept에 `target_delta`(12축) 선언; `recovery_health_pack`→`recovery_pack` |

### 5.2 마이그레이션(초안, 스테이징)
* `0010_axis_schema_version.sql`: `vibe_checkins`·`vibe_history`에 `axis_schema_version`, `form_version`.
* `0011_person_state.sql`: `person_states(user_id, v_bar jsonb, delta_v jsonb, sigma jsonb, axis_schema_version, estimated_at)` RLS 본인만, **export 뷰 없음**.
* `0012_prescriptions.sql`: `prescriptions(action_policy_id, target_vector jsonb, stimulus_refs text[], explanation jsonb, legacy_text jsonb)`, `prescription_events`, `effect_observations`.
* `0013_schema_isolation.sql`: research/derived 생성, `derived.effect_releases`(k≥20, `no_identifiers`), 역할·GRANT(M4 024 패턴).

### 5.3 코드 경로
| 경로 | 변경 |
|---|---|
| `src/lib/tco/` | `mode → target_delta` 해석기; `sensory-prescription.ts`(레지스트리 클라이언트·에너지·하드 제약·설명) |
| `src/lib/agent/`(LangGraph) | ActionPolicy 노드 뒤에 `PrescriptionNode`(결정론, LLM 미사용) 삽입; LLM은 설명 문구 다듬기만, 린터 통과 필수 |
| `src/lib/state/`(신규) | 이중 시간척도 칼만(`[vBar; deltaV]`), VBTI baseline 수입 어댑터(동의 토큰) |
| `src/lib/safety/` | 어휘표 확장(진단·운명 결정·압박), `overload` 명칭 |
| `src/lib/prompt-registry.ts` | 처방 설명 프롬프트 버전 등록(13) |
| `tests/eval`, `tests/safety` | H-F1 블라인드 할당 테스트, 처방 L1 자극 미사용 테스트, 사람 좌표 외부 응답 0 테스트 |

### 5.4 테스트
| ID | 검증 |
|---|---|
| T-F1 | 체크인 저장에 `axis_schema_version` 없으면 거부 |
| T-F2 | `person_states` 외부 API 응답 0건(어떤 엔드포인트도 직렬화 안 함) |
| T-F3 | 처방 후보에 L1·llm 자극 0건 |
| T-F4 | decline·무응답 시 선호·B 불변 |
| T-F5 | prior on/off 할당이 사용자·주 단위로 균형, 고지 문구 노출 |
| T-F6 | `effect_releases` k<20 행 0, 식별자 열 0 |
| T-F7 | Semgrep: 제품 코드 `research.` 참조 0, 금지 어휘 0 |
| T-F8 | 기존 manse goldset 전부 통과(회귀) |

---

## 6. 로드맵·지표
| 단계 | 기간 | 산출 | 완료 기준 |
|---|---|---|---|
| M0 정합 | 2주 | 5.1 계약·0010·어휘 변경·격리 초안·T-F1/2/7 | 스테이징 테스트 녹색 |
| M1 상태 | 4주 | 이중 시간척도 상태, VBTI baseline 수입(동의), H-F3 분석 | 예측 오차 보고 |
| M2 처방 | 6주 | 레지스트리 처방 + 확인 게이트, H-F2 A/B 사전 등록·실행 | PAP 동결, 첫 결과 |
| M3 검정 | 8주 | H-F1 고지 블라인드 교차, 효과 행렬 B, `effect_releases` | 결과 공개(통과·실패 무관) |

**북극성:** 레지스트리 자극으로 처방된 일수 / 확인 게이트 수용률 / 영수증 완료율.
**보호:** 결정론 문구 린터 위반 0, 사람 좌표 외부 노출 0, 금지 추론 이벤트 0.

---

## 7. 결정 요청
| ID | 사안 | 권고 |
|---|---|---|
| D-F1 | 사주 prior의 정책 가중을 H-F1 결과에 연동 | 연동(비유의 시 가중 0, 서사층 유지) |
| D-F2 | `burnout`·`recovery_health_pack` 명칭 변경 | `overload`·`recovery_pack` |
| D-F3 | VBTI baseline 수입 경로 | PRD-23 지갑 범위 `state_baseline`(동의·철회 24h) |
| D-F4 | 처방 자극 모달리티 1차 | 음악·향·차·좌석(레지스트리 L2 보유 순) |
| D-F5 | 효과 집계 레지스트리 환류 공개 등급 | k≥20 익명 집계만 공개 |

## 8. 리스크
* **H-F1 비유의 가능성:** 제품 정체성 충격 → 사전에 "prior는 서사·의식 층으로 재배치" 경로를 공지해 두면 결과가 어느 쪽이든 제품은 유지된다.
* **레지스트리 L2 자극 부족:** 초기엔 음악·좌석만 → 모달리티 없는 처방은 `legacyText`로 자연 폴백.
* **출생 정보 민감성:** research 복사 금지, 가명 ID, 격리 테스트 T-F2·F6.
* **상태 모델 과적합:** 사용자별 B는 집단 사전으로 수축, n 적을 때 집단 효과 우선.
* **어휘 변경의 사용자 혼란:** 1 릴리스 별칭 유지, 변경 사유 고지.

---

## 부록 A. 마스터 인덱스 반영
* §2.2에 `6. vf_aem_vbti_integration_plan_v1.md — 이중 시간척도 사람 상태, 레지스트리 감각 처방, Run-Receipt 효과 행렬, prior 증분 검정` 추가.
* §3 의존 그래프: `MVA → VF(person_states)`, `PRD-0 → VF(처방)`, `PRD-23 → VF(VBTI baseline)`, `VF → 레지스트리(effect_releases)`, `IP 1호 → VF(첫 적용)`.
* §4 셀 지도: D-①(VF 상태), D-②(VF 처방), B/A-③(VF→좌석·구독), E-①(효과 집계).
