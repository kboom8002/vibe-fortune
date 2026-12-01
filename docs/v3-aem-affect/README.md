# Vibe-Fortune v3-aem-affect 문서 세트

VF의 사람 상태·감각 처방·결과 루프를 AEM-Vibe OS 5.0과 정합시키고 VBTI 기준선과 연결하는 개발 문서. **[00_START_HERE.md](00_START_HERE.md)부터 읽는다.** 작업은 [WORK_ORDER.md](WORK_ORDER.md).

이상은 (㈜디지털미디어네트워크 대표) · v0.1 · 2026-11-06

| 영역 | 파일 |
|---|---|
| 시작 · 실사 · 지시 | [00_START_HERE](00_START_HERE.md) · [WP00](WP00_BASELINE_AUDIT.md) · [WORK_ORDER](WORK_ORDER.md) |
| 명세 | [01 제품 정의](docs/01_제품정의_상태처방결과.md) · [02 상태·이중 시간척도](docs/02_사람상태_이중시간척도.md) · [03 감각 처방](docs/03_감각처방_레지스트리.md) · [04 결과 루프](docs/04_결과루프_효과행렬.md) · [05 prior 검정](docs/05_prior_증분검정.md) · [06 데이터 모델](docs/06_데이터모델_이관.md) · [07 안전·격리·어휘](docs/07_안전_격리_어휘.md) · [08 VBTI 연계](docs/08_VBTI_연계.md) · [09 테스트·게이트](docs/09_테스트_릴리스게이트.md) |
| 결정 · 작업 | [adr/ F-01~F-06](adr/) · [workpacks/ FWP00~04](workpacks/) · [prompts/](prompts/) · [요구 FV-001~](traceability/vf_requirements.csv) |
| 기계 계약 | [contracts/vf/](contracts/vf/) JSON Schema 5종 · `zod/` 초안 · examples · negative · lint_terms · semgrep · validator |
| 팩 · DB | [tco-packs/vibe_state_pack.v0.3.yaml](tco-packs/vibe_state_pack.v0.3.yaml) · [db/](db/) 0010~0013 초안 · 대응표 · RLS |
| 평가 | [evals/](evals/) |
| 참고(복사본) | [reference/](reference/) |

## 검증
```bash
pip install jsonschema && python3 -I contracts/vf/validate_vf.py
semgrep --config contracts/vf/semgrep.yml src/
```

## 이 세트가 하지 않은 것
앱 코드 · 마이그레이션 실행 · 배포 · DB 실측(WP00 §3 `[미실행]`) · 실험 수행은 하지 않았다. 마이그레이션은 초안이다. 저장소 문서 일부와 스키마·팩·마이그레이션 파일을 읽고 썼다. 모든 작업팩은 planned, 모든 실험은 사전 등록 전이며 결과 수치는 없다.
