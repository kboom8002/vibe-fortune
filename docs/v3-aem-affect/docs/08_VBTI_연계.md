# 08 · VBTI 연계

## 1. 위치 (2층 모델)
| 층 | VBTI | VF | 공유 |
|---|---|---|---|
| 사람 상태 느린 V̄ | 4축 결과 | — | 동의 시 VF가 수입(`state_baseline`) |
| 사람 상태 빠른 δV | — | 5축 체크인 | 공유 안 함 |
| 자극 좌표 | 리빙랩 L2 | 소비 | 레지스트리만 |
| 결과 | reading_impact | Run-Receipt·효과 | 집계만 derived |

## 2. 기준선 수입
`POST /state/baseline/import` ← PRD-23 토큰(범위 `state_baseline`) → VBTI 4축 + 측정일 → crosswalk(VBTI M4 D03 §4) → \(\bar V_0\), Σ. 타입 라벨은 공변량 열에만. 철회 시 24h 내 V̄ 재초기화(집단 평균).

## 3. crosswalk 소유
변환 행렬은 VBTI `derived.crosswalks`. VF는 버전 조회·적용만, 자체 추정 금지(단일 소스).

## 4. 공동 연구
H0-state(VBTI 소유, VF 동의 사용자 데이터 기여 — 가명 체크인 집계만), H-F3(공동), H-F4(VF 효과 vs 리빙랩 L2 좌표 방향 일치, 공동).

## 5. 역방향
VF → VBTI로 보내는 것 없음. VBTI 결과 화면에 "오늘 상태 운영은 VF에서" 링크만(동의 범위 밖 데이터 없음).
