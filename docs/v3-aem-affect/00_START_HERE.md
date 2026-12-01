# v3-aem-affect · 시작하기

TCO-Vibe Fortune Coach v2(VF)의 **사람 상태·감각 처방·결과 루프**를 AEM-Vibe OS 5.0 좌표·레지스트리·측정 체계와 정합시키고, VBTI와 상태 기준선을 연결하는 개발 문서 세트다.

- 작성: 이상은 (㈜디지털미디어네트워크 대표) · 2026-11-06 · v0.1
- 넣을 위치: `vibe-fortune/docs/v3-aem-affect/` — 기존 `docs/00~14`, `AGENTS.md`, `schemas/`, `tco-packs/`를 **덮어쓰지 않는다.**
- 코드 · 마이그레이션 실행 · 배포 · 모집을 포함하지 않는다. 모든 작업팩은 `planned`다. AGENTS.md §2 Prime Directive(만세 계산은 결정론 모듈, LLM은 해석만)와 §4 금지 행동을 그대로 따른다.

## 1. 가장 먼저 할 일 (오늘)
**FWP00의 첫 항목부터 한다.** 체크인 5축·처방·영수증이 쌓이고 있지만 좌표 버전과 측정 연결이 없다. 숫자를 더 모으기 전에 **`axisSchemaVersion` 자리**와 **사람 좌표가 밖으로 나가지 않는 경계**를 먼저 만든다.
1. `vibe_checkins`·`vibe_history`·`run_receipts`·`forecast_feedbacks` 행 수와 `sensoryPrescription` 필드 채움률을 스테이징에서 읽기 전용 덤프 → [WP00](WP00_BASELINE_AUDIT.md) §3.
2. `contracts/vf/` 계약을 Zod(`src/schemas/`)와 JSON Schema 양쪽으로 넣고 테스트 통과.
3. `0010` 초안을 스테이징에만 적용.
4. D-F2(명칭 변경)·D-F3(VBTI 기준선 수입 경로) 결정 전에는 FWP02·FWP03 착수 금지.

## 2. 읽는 순서
| 순서 | 문서 | 왜 |
|---|---|---|
| 1 | [WP00 기준선 실사](WP00_BASELINE_AUDIT.md) | 상태·처방·결과가 어디에 어떤 형식으로 있는가 |
| 2 | [01 제품 정의](docs/01_제품정의_상태처방결과.md) | 사용자·파트너가 받는 것, 비목표 |
| 3 | [02 상태 좌표·이중 시간척도](docs/02_사람상태_이중시간척도.md) | 5축→MVA, \([\bar V; δV]\) |
| 4 | [03 레지스트리 감각 처방](docs/03_감각처방_레지스트리.md) | mode→목표 Δ→L2 자극→확인 게이트 |
| 5 | [04 결과 루프·효과 행렬](docs/04_결과루프_효과행렬.md) | Run-Receipt→B→선택 제어 |
| 6 | [05 prior 증분 검정](docs/05_prior_증분검정.md) | H-F1 설계 |
| 7 | [07 안전·격리·어휘](docs/07_안전_격리_어휘.md) | 출시 차단 조건 |
| 8 | [06 데이터 모델·이관](docs/06_데이터모델_이관.md) · [08 VBTI 연계](docs/08_VBTI_연계.md) · [09 테스트·게이트](docs/09_테스트_릴리스게이트.md) | 구현 |
| 9 | [WORK_ORDER.md](WORK_ORDER.md) → [workpacks/](workpacks/) → [prompts/](prompts/) → [adr/](adr/) | 작업 |

## 3. 첫 출시 범위
| 단계 | 작업팩 | 받는 것 |
|---|---|---|
| M0 정합 | FWP00 | 계약·0010·어휘·격리 초안, 사람 좌표 비노출 테스트 |
| M1 상태 | FWP01 | 이중 시간척도 상태, VBTI 기준선 수입(동의), H-F3 |
| M2 처방 | FWP02 | 레지스트리 처방 + 확인 게이트, H-F2 A/B |
| M3 검정 | FWP03~04 | H-F1 고지 블라인드 교차, 효과 행렬 B, `effect_releases` |

## 4. 하지 말 것
- 사주·대운·일운을 정동 좌표에 넣지 않는다. prior → 정책 모드까지만, 자극 선택은 현재 상태 좌표만.
- 사람 좌표(`person_states`)·출생 정보·차트를 어떤 API로도 외부에 직렬화하지 않는다. 레지스트리에는 사람 좌표가 올라가지 않는다.
- L1·LLM 좌표 자극을 처방 후보에 넣지 않는다.
- VBTI 타입 라벨로 자극을 고르지 않는다(기준선 \(\bar V\)만, 라벨은 공변량).
- 건강·진단 어휘(`burnout` 등)를 노출 문구에 쓰지 않는다. "결정론적 예측" 문구 금지는 그대로.
- `research.*`를 제품 코드에서 참조하지 않는다. 출생 정보를 research로 복사하지 않는다.

## 5. 결정 대기 (저자)
| 번호 | 결정 | 기본값 |
|---|---|---|
| D-F1 | prior 정책 가중을 H-F1 결과에 연동 | 연동(비유의 시 가중 0, 서사층 유지) |
| D-F2 | `burnout`→`overload`, `recovery_health_pack`→`recovery_pack` | 변경(1 릴리스 별칭) |
| D-F3 | VBTI 기준선 수입 경로 | PRD-23 지갑 `state_baseline` 범위 |
| D-F4 | 처방 모달리티 1차 | 음악·향·차·좌석 |
| D-F5 | 효과 집계 공개 등급 | k≥20 익명 집계만 |

## 6. 구성
```
v3-aem-affect/
├─ 00_START_HERE.md · README.md · WORK_ORDER.md · WP00_BASELINE_AUDIT.md · AGENTS_addendum.md
├─ docs/01~09      명세 9편
├─ adr/F-01~F-06   결정 기록
├─ workpacks/FWP00~04 · prompts/FWPxx_PROMPT.md
├─ contracts/vf/   JSON Schema 5종 + examples + negative + zod/ 초안 + lint_terms + semgrep + validator
├─ tco-packs/      vibe_state_pack.v0.3 초안(target_delta)
├─ db/             0010~0013 초안 · 대응표 · RLS
├─ evals/          케이스 · PAP 요지
├─ traceability/   요구 FV-001~
└─ reference/      결합 계획 v1.0 · C-0 1-pager · PRD-23 · PRD-17
```
