import type { ContextTensor } from "@/schemas/context-tensor.schema";

export type Hf1Arm = "with_prior" | "masked";

export interface Hf1WeeklyAssignment {
  week: number;
  arm: Hf1Arm;
}

export const HF1_INFORMED_BLIND_CONSENT_TEXT =
  "H-F1 실험 안내: 본 주간 평가 기간 동안 매주 무작위로 사주 구조 prior 가중치가 정책 산출에 반영되거나(with_prior) 비활성화(masked)될 수 있으며, 두 경우 모두 운세 서사와 안전 가이드라인은 동일하게 제공됩니다. 언제든 설정에서 철회할 수 있습니다.";

function hashSeed(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * FWP04 (FV-040 / T-F5): Generates balanced 2-week block-randomized arms across `totalWeeks`.
 * Guarantees exact 50/50 within-subject balance when totalWeeks is even (default 8 weeks = 4+4).
 */
export function assignHf1WeeklyArms(
  subjectSeed: string,
  totalWeeks = 8
): Hf1WeeklyAssignment[] {
  const assignments: Hf1WeeklyAssignment[] = [];
  const totalBlocks = Math.ceil(totalWeeks / 2);

  for (let blockIdx = 0; blockIdx < totalBlocks; blockIdx++) {
    const bit = hashSeed(`${subjectSeed}:block:${blockIdx}`) & 1;
    const blockArms: [Hf1Arm, Hf1Arm] =
      bit === 0 ? ["with_prior", "masked"] : ["masked", "with_prior"];

    const w1 = blockIdx * 2 + 1;
    const w2 = blockIdx * 2 + 2;
    if (w1 <= totalWeeks) assignments.push({ week: w1, arm: blockArms[0] });
    if (w2 <= totalWeeks) assignments.push({ week: w2, arm: blockArms[1] });
  }

  return assignments;
}

/**
 * FWP04 (FV-041): Masks chart/prior temporal signals on a ContextTensor when arm === "masked",
 * keeping userStateAxis, domainAxis, and channelAxis intact.
 */
export function maskContextTensorForHf1(
  tensor: ContextTensor,
  arm: Hf1Arm
): ContextTensor {
  if (arm === "with_prior") {
    return tensor;
  }

  return {
    ...tensor,
    evidenceAxis: tensor.evidenceAxis.filter(
      (item) =>
        !item.startsWith("syncScore:") &&
        !item.startsWith("dominantVibeElement:")
    ),
    temporalAxis: {},
  };
}

function computeModelMetrics(actuals: number[], preds: number[], numParams: number) {
  const n = actuals.length;
  if (n === 0 || n !== preds.length) {
    return { r2: 0, aic: 0, rss: 0 };
  }
  const meanY = actuals.reduce((a, b) => a + b, 0) / n;
  let tss = 0;
  let rss = 0;
  for (let i = 0; i < n; i++) {
    const err = actuals[i] - preds[i];
    rss += err * err;
    const dev = actuals[i] - meanY;
    tss += dev * dev;
  }
  const r2 = tss > 0 ? Math.max(0, 1 - rss / tss) : 0;
  const safeRss = Math.max(rss, 1e-9);
  const aic = n * Math.log(safeRss / n) + 2 * numParams;
  return { r2, aic, rss };
}

/**
 * FWP04 (FV-043): Computes incremental explanatory power (ΔR² and ΔAIC) between
 * state-only baseline predictions and state+prior predictions.
 */
export function computeHf1Comparison(params: {
  actuals: number[];
  stateOnlyPreds: number[];
  statePlusPriorPreds: number[];
  stateOnlyParams?: number;
  extraPriorParams?: number;
}): {
  r2StateOnly: number;
  r2StatePlusPrior: number;
  deltaR2: number;
  aicStateOnly: number;
  aicStatePlusPrior: number;
  deltaAIC: number;
} {
  const pBase = params.stateOnlyParams ?? 3;
  const pExtra = params.extraPriorParams ?? 2;

  const base = computeModelMetrics(params.actuals, params.stateOnlyPreds, pBase);
  const full = computeModelMetrics(
    params.actuals,
    params.statePlusPriorPreds,
    pBase + pExtra
  );

  return {
    r2StateOnly: Number(base.r2.toFixed(4)),
    r2StatePlusPrior: Number(full.r2.toFixed(4)),
    deltaR2: Number((full.r2 - base.r2).toFixed(4)),
    aicStateOnly: Number(base.aic.toFixed(4)),
    aicStatePlusPrior: Number(full.aic.toFixed(4)),
    deltaAIC: Number((base.aic - full.aic).toFixed(4)), // positive => full improves AIC
  };
}

export function withdrawHf1Participation(consentState: {
  enrolled: boolean;
  withdrawnAt?: string;
}): { enrolled: false; withdrawnAt: string } {
  return {
    enrolled: false,
    withdrawnAt: consentState.withdrawnAt ?? new Date().toISOString(),
  };
}
