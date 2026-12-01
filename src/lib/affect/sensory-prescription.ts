import type { AxisKeyType } from "@/schemas/person-state.schema";
import type { SensoryCandidate, SensoryPrescriptionV2 } from "@/schemas/sensory-prescription-v2.schema";
import {
  AXIS_SCHEMA_VERSION,
  createConstantAxisVector,
  createZeroAxisVector,
  lintNonClinicalText,
  VIBE_12_AXES,
  type AxisVector,
  type DualTimescaleState,
} from "./kalman-person-state";

export type PolicyMode = "Expansion" | "Consolidation" | "Cleanup" | "Recovery";
export type WarmthCompetence = "Warmth" | "Competence" | "Balanced";

export const TARGET_DELTA: Record<PolicyMode, Partial<AxisVector>> = {
  Recovery: { v2: -0.4, d2: 0.5, s2: -0.3 },
  Consolidation: { s1: 0.4, d3: 0.2, v2: -0.2 },
  Expansion: { v2: 0.3, d1: 0.4, c3: 0.2 },
  Cleanup: { s1: 0.5, s2: -0.4 },
};

export const WARMTH_COMPETENCE_DELTA: Record<WarmthCompetence, Partial<AxisVector>> = {
  Warmth: { s3: 0.2, c3: 0.1 },
  Competence: { s1: 0.2 },
  Balanced: {},
};

export interface RegistryStimulusCandidate {
  stimulusRef: string;
  label: string;
  modality: SensoryCandidate["modality"];
  conformanceLevel: "L1" | "L2" | "L3" | "llm";
  raterCount: number;
  mean: Partial<AxisVector>;
  sigmaDiag?: Partial<AxisVector>;
}

export interface PrescriptionHardContext {
  localHour?: number; // 0-23
  location?: "home" | "out" | "office";
  declinedStimuli?: Array<{ stimulusRef: string; declinedAtIso: string }>;
  excludedStimuli?: string[];
  hasSafetyBlock?: boolean;
  nowIso?: string;
}

const MODALITY_KO_LABEL: Record<SensoryCandidate["modality"], string> = {
  audio: "음악",
  scent: "향",
  taste: "음료/차",
  space: "공간",
  "venue-seat": "좌석 환경",
  light: "조명",
  image: "이미지",
  product: "도구",
};

const AXIS_KO_DESC: Record<AxisKeyType, { high: string; low: string }> = {
  v1: { high: "긍정 정서", low: "차분한 정서" },
  v2: { high: "높은 각성", low: "낮은 각성" },
  v3: { high: "깊은 긴장 완화", low: "가벼운 이완" },
  s1: { high: "구조 정렬", low: "유연성" },
  s2: { high: "높은 감각 밀도", low: "정돈된 여백" },
  s3: { high: "온기감", low: "담백함" },
  d1: { high: "전진 동력", low: "안정 동력" },
  d2: { high: "높은 회복감", low: "활동 중심" },
  d3: { high: "깊은 몰입", low: "가벼운 환기" },
  c1: { high: "개방성", low: "내면 집중" },
  c2: { high: "선명한 경계", low: "부드러운 연결" },
  c3: { high: "사회적 포용", low: "혼자만의 안정" },
};

function clampSigned(x: number): number {
  return Math.max(-1, Math.min(1, x));
}

export function computeTargetVector(
  vHat: AxisVector,
  mode: PolicyMode,
  warmthVsCompetence: WarmthCompetence = "Balanced"
): { targetMean: AxisVector; targetWeights: AxisVector } {
  const modeDelta = TARGET_DELTA[mode];
  const wcDelta = WARMTH_COMPETENCE_DELTA[warmthVsCompetence];
  const targetMean = createZeroAxisVector();
  const targetWeights = createConstantAxisVector(1);

  for (const ax of VIBE_12_AXES) {
    const dMode = modeDelta[ax] ?? 0;
    const dWc = wcDelta[ax] ?? 0;
    targetMean[ax] = Number(clampSigned(vHat[ax] + dMode + dWc).toFixed(4));
    if (dMode !== 0 || dWc !== 0) {
      targetWeights[ax] = 2;
    }
  }

  return { targetMean, targetWeights };
}

function isWithinDeclineCooldown(
  stimulusRef: string,
  declinedList: Array<{ stimulusRef: string; declinedAtIso: string }> | undefined,
  nowMs: number,
  cooldownDays = 7
): boolean {
  if (!declinedList || declinedList.length === 0) return false;
  const cooldownMs = cooldownDays * 24 * 60 * 60 * 1000;
  return declinedList.some((d) => {
    if (d.stimulusRef !== stimulusRef) return false;
    const t = new Date(d.declinedAtIso).getTime();
    return Number.isFinite(t) && nowMs - t >= 0 && nowMs - t < cooldownMs;
  });
}

function buildSafeExplanation(
  candidate: RegistryStimulusCandidate,
  targetWeights: AxisVector
): SensoryCandidate["explanation"] {
  const rankedAxes = [...VIBE_12_AXES]
    .filter((ax) => typeof candidate.mean[ax] === "number")
    .sort((a, b) => targetWeights[b] - targetWeights[a])
    .slice(0, 3);

  const selectedAxes = rankedAxes.length > 0 ? rankedAxes : (["v2", "d2"] as AxisKeyType[]);
  const axesPayload = selectedAxes.map((ax) => {
    const mean = Number((candidate.mean[ax] ?? 0).toFixed(3));
    const sd = Number(Math.sqrt(candidate.sigmaDiag?.[ax] ?? 0.15).toFixed(3));
    return { axisKey: ax, mean, sd };
  });

  const phrases = axesPayload.slice(0, 2).map((a) => {
    const map = AXIS_KO_DESC[a.axisKey as AxisKeyType];
    if (!map) return a.axisKey;
    return a.mean >= 0 ? map.high : map.low;
  });

  const modalityKo = MODALITY_KO_LABEL[candidate.modality] || "자극";
  let text = `${candidate.label}(${modalityKo})은(는) 평가자 ${candidate.raterCount}명에게 ${phrases.join(" · ")} 특성으로 보고되었습니다.`;
  if (text.length > 140) {
    text = text.slice(0, 137) + "...";
  }

  const lint = lintNonClinicalText(text);
  if (!lint.ok) {
    text = `${candidate.label} 자극은 평가자 ${candidate.raterCount}명의 기록을 바탕으로 선정되었습니다.`;
  }

  return {
    axes: axesPayload,
    text,
  };
}

const DEFAULT_LEGACY_TEXT: Record<PolicyMode, NonNullable<SensoryPrescriptionV2["legacyText"]>> = {
  Recovery: {
    color: "낮은 채도의 아이보리 · 세이지 그린",
    light: "간접 조명 또는 2700K 전구색",
    space: "소음을 줄인 조용한 휴식 코너",
    rhythm: "느린 호흡과 짧은 산책",
    ritual: "따뜻한 카페인 프리 티 한 잔으로 호흡 정리",
  },
  Consolidation: {
    color: "차분한 네이비 · 샌드 베이지",
    light: "균일한 4000K 간접 주광",
    space: "필수 도구만 남긴 정돈된 데스크",
    rhythm: "25분 집중 + 5분 휴식 블록",
    ritual: "현재 진행 중인 핵심 산출물 1건 마감 확인",
  },
  Expansion: {
    color: "선명한 코발트 블루 · 웜 화이트",
    light: "자연광 중심의 밝은 환경",
    space: "시야가 트인 창가나 개방형 테이블",
    rhythm: "경쾌한 박자의 40분 탐색 세션",
    ritual: "아이디어 스케치 후 실행 가능한 1단계 분리",
  },
  Cleanup: {
    color: "모노톤 슬레이트 · 쿨 화이트",
    light: "책상 위국부 조명 집중",
    space: "알림과 보조 탭을 닫은 단일 작업 공간",
    rhythm: "짧은 체크리스트 정산 사이클",
    ritual: "미완료 항목 중 보류할 1가지를 명시적으로 분리",
  },
};

/**
 * FWP02 (FV-020 ~ FV-024): Zero-LLM deterministic L2+ sensory prescription selector.
 * Never selects L1 or LLM-generated coordinates. Enforces hard constraints & returns legacyText fallback.
 */
export function selectDeterministicPrescriptions(params: {
  actionPolicyRef: string;
  mode: PolicyMode;
  warmthVsCompetence?: WarmthCompetence;
  personState: Pick<DualTimescaleState, "vHat" | "sigmaDiag">;
  candidates: RegistryStimulusCandidate[];
  context?: PrescriptionHardContext;
}): SensoryPrescriptionV2 {
  const ctx = params.context ?? {};
  const nowIso = ctx.nowIso ?? new Date().toISOString();
  const nowMs = new Date(nowIso).getTime();
  const { targetMean, targetWeights } = computeTargetVector(
    params.personState.vHat,
    params.mode,
    params.warmthVsCompetence ?? "Balanced"
  );

  const isNight =
    typeof ctx.localHour === "number" && (ctx.localHour >= 22 || ctx.localHour < 6);
  const excludedSet = new Set(ctx.excludedStimuli ?? []);

  const ranked = ctx.hasSafetyBlock
    ? []
    : params.candidates
        // Hard L2/L3 conformance & minimum rater floor (T-F3: zero L1/llm leakage)
        .filter(
          (c) =>
            (c.conformanceLevel === "L2" || c.conformanceLevel === "L3") &&
            c.raterCount >= 10
        )
        // Hard operational constraints (T-F10)
        .filter((c) => {
          if (excludedSet.has(c.stimulusRef)) return false;
          if (isWithinDeclineCooldown(c.stimulusRef, ctx.declinedStimuli, nowMs, 7)) {
            return false;
          }
          if (isNight && (c.mean.v2 ?? 0) > 0.3) {
            return false;
          }
          return true;
        })
        .map((c) => {
          let energy = 0;
          for (const ax of VIBE_12_AXES) {
            const cMean = c.mean[ax] ?? 0;
            const cVar = c.sigmaDiag?.[ax] ?? 0.25;
            const uVar = params.personState.sigmaDiag[ax] ?? 0.5;
            const lambda = targetWeights[ax];
            const diff = cMean - targetMean[ax];
            energy += lambda * (diff * diff) + lambda * (cVar + uVar) * 0.25;
          }
          return { candidate: c, energy: Number(energy.toFixed(4)) };
        })
        .sort((a, b) => a.energy - b.energy)
        .slice(0, 3);

  const selectedCandidates: SensoryCandidate[] = ranked.map(({ candidate, energy }) => ({
    stimulusRef: candidate.stimulusRef,
    modality: candidate.modality,
    conformanceLevel: candidate.conformanceLevel as "L2" | "L3",
    n: candidate.raterCount,
    energy,
    explanation: buildSafeExplanation(candidate, targetWeights),
  }));

  const targetAxes: SensoryPrescriptionV2["targetVector"]["axes"] = {};
  for (const ax of VIBE_12_AXES) {
    targetAxes[ax] = {
      mean: targetMean[ax],
      sd: 0.2,
      n: 1,
      source: "design_value",
    };
  }

  return {
    actionPolicyRef: params.actionPolicyRef,
    mode: params.mode,
    targetVector: {
      axisSchemaVersion: AXIS_SCHEMA_VERSION,
      axes: targetAxes,
      conformanceLevel: "L1",
    },
    candidates: selectedCandidates,
    ...(selectedCandidates.length === 0
      ? { legacyText: DEFAULT_LEGACY_TEXT[params.mode] }
      : {}),
    createdAt: nowIso,
  };
}
