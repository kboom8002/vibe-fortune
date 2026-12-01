## v3-aem-affect 작업 규칙 (AGENTS.md에 추가 제안 — 승인 후 편집)

- 사주·대운·일운은 정동 좌표(VibeVector)에 들어가지 않는다. prior는 정책 모드까지만; 자극 선택은 현재 상태 좌표만.
- 사람 상태는 분포 `{mean, sd, n}` + `axisSchemaVersion` + `domainContext:'person'`으로 다루고, 어떤 API 응답에도 직렬화하지 않는다.
- 감각 처방은 레지스트리 L2 자극의 결정론 선택 + 확인 게이트. LLM은 설명 문구만 다듬고 계약·린터를 통과해야 한다. L1·llm 좌표 자극은 후보에 넣지 않는다.
- Run-Receipt·다음 체크인은 효과 관측이다. 개인 효과는 외부로 나가지 않고, k≥20 익명 집계만 환류한다. "효과"는 인과 주장이 아니다.
- `burnout` 등 건강 함의 어휘는 노출 문구에 쓰지 않는다(`contracts/vf/lint_terms.json`). 결정론·공포·본질화·관계 조작 어휘 동일.
- 제품 코드는 `research.*`를 참조하지 않는다. 출생 정보·차트는 research로 복사하지 않는다.
- 수치는 PageNumeric: 출처 URI 없는 숫자를 문서·UI에 쓰지 않는다. 성과 주장은 사전 등록 실험 결과만.
