# contracts/vf (v3-aem-affect)

| 스키마 | 용도 | 핵심 거부 규칙 |
|---|---|---|
| VibeVector | C-0 공통 좌표(복사본) | 단일값·버전 누락 거부 |
| PersonState | 이중 시간척도 사람 상태 | `exportable:false` 고정, `domainContext:'person'` |
| SensoryPrescriptionV2 | 레지스트리 감각 처방 | 후보는 **L2/L3만**, n≥10, 축 ≤3, targetVector는 L1 설계값 |
| PrescriptionEvent | 확인 게이트 | shown/decline에 preferenceDelta 금지 |
| EffectObservation | 효과 관측 | 식별자 필드 금지(userId·birthProfile·email) |

`zod/`에 같은 제약의 Zod 초안이 있다(저장소 `src/schemas/`에 편입 시 JSON Schema와 동기 유지 — 테스트로 강제).
검증: `python3 -I validate_vf.py`. `lint_terms.json`·`semgrep.yml`은 CI 린터 입력.
