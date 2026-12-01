import type { AxisKeyType, PersonState } from "@/schemas/person-state.schema";

export const AXIS_SCHEMA_VERSION = "5.0-candidate-1" as const;
export const CROSSWALK_VERSION = "cw-5axis-to-12axis-v1" as const;

export const VIBE_12_AXES: readonly AxisKeyType[] = [
  "v1", "v2", "v3",
  "s1", "s2", "s3",
  "d1", "d2", "d3",
  "c1", "c2", "c3",
] as const;

export type AxisVector = Record<AxisKeyType, number>;

export interface VibeCheckInNumericInput {
  valence: number;
  arousal: number;
  energy: number;
  focus: number;
  socialLoad: number;
  sleepHours?: number;
}

export interface KalmanConfig {
  rho: number; // Fast deviation decay factor (default 0.7/day)
  qSlow: number; // Process noise variance for baseline vBar (q_slow << q_fast)
  qFast: number; // Process noise variance for transient deltaV
  obsVarianceMapped: number; // Measurement noise on mapped axes
  obsVarianceUnmapped: number; // High measurement noise (1.0) on unmapped axes
}

export const DEFAULT_KALMAN_CONFIG: KalmanConfig = {
  rho: 0.7,
  qSlow: 0.01,
  qFast: 0.25,
  obsVarianceMapped: 0.15,
  obsVarianceUnmapped: 1.0,
};

export interface DualTimescaleState {
  userRef: string;
  vBar: AxisVector;
  deltaV: AxisVector;
  vHat: AxisVector;
  sigmaDiag: AxisVector;
  uncertaintyBand: Record<AxisKeyType, { low: number; high: number }>;
  axisSchemaVersion: string;
  crosswalkVersion: string | null;
  baselineSource: "vbti_import" | "population" | "none";
  estimatedAt: string;
  exportable: false;
}

export function createZeroAxisVector(): AxisVector {
  return {
    v1: 0, v2: 0, v3: 0,
    s1: 0, s2: 0, s3: 0,
    d1: 0, d2: 0, d3: 0,
    c1: 0, c2: 0, c3: 0,
  };
}

export function createConstantAxisVector(val: number): AxisVector {
  return {
    v1: val, v2: val, v3: val,
    s1: val, s2: val, s3: val,
    d1: val, d2: val, d3: val,
    c1: val, c2: val, c3: val,
  };
}

function clampSigned(x: number): number {
  return Math.max(-1, Math.min(1, x));
}

function clampUnit(x: number): number {
  return Math.max(0, Math.min(1, x));
}

function normalizeScore(score0to10: number): number {
  return clampSigned((score0to10 - 5) / 5);
}

/**
 * Projects a raw 5-axis check-in (0..10 preserved separately) into the 12-axis coordinate space
 * per docs/v3-aem-affect/docs/02_사람상태_이중시간척도.md.
 * Unmapped axes receive measurement variance 1.0 so prior uncertainty remains explicit.
 */
export function checkInTo12AxisObservation(input: VibeCheckInNumericInput): {
  z: AxisVector;
  obsVariance: AxisVector;
  mappedAxes: AxisKeyType[];
} {
  const z = createZeroAxisVector();
  const obsVariance = createConstantAxisVector(1.0);

  const valence = normalizeScore(input.valence);
  const arousal = normalizeScore(input.arousal);
  const energy = normalizeScore(input.energy);
  const focus = normalizeScore(input.focus);
  const socialLoad = normalizeScore(input.socialLoad);

  z.v1 = valence;
  z.v2 = clampSigned(0.7 * arousal + 0.3 * energy);
  z.d2 = clampSigned(-0.6 * energy);
  z.d3 = focus;
  z.s1 = focus;
  z.c3 = clampSigned(-socialLoad);

  const mappedAxes: AxisKeyType[] = ["v1", "v2", "d2", "d3", "s1", "c3"];
  for (const ax of mappedAxes) {
    obsVariance[ax] = DEFAULT_KALMAN_CONFIG.obsVarianceMapped;
  }

  return { z, obsVariance, mappedAxes };
}

/**
 * Dual-timescale Kalman filter update on [vBar; deltaV] per axis.
 * Slow baseline vBar adapts gently (qSlow << qFast), while fast state deltaV decays with rho=0.7.
 */
export function stepDualTimescaleKalman(params: {
  userRef: string;
  prevState?: Pick<DualTimescaleState, "vBar" | "deltaV" | "sigmaDiag" | "baselineSource">;
  checkIn: VibeCheckInNumericInput;
  config?: KalmanConfig;
  nowIso?: string;
}): DualTimescaleState {
  const cfg = params.config ?? DEFAULT_KALMAN_CONFIG;
  const { z, obsVariance } = checkInTo12AxisObservation(params.checkIn);

  const prevVBar = params.prevState?.vBar ?? createZeroAxisVector();
  const prevDeltaV = params.prevState?.deltaV ?? createZeroAxisVector();
  const prevSigma = params.prevState?.sigmaDiag ?? createConstantAxisVector(0.6);

  const vBar = createZeroAxisVector();
  const deltaV = createZeroAxisVector();
  const vHat = createZeroAxisVector();
  const sigmaDiag = createZeroAxisVector();
  const uncertaintyBand = {} as Record<AxisKeyType, { low: number; high: number }>;

  for (const ax of VIBE_12_AXES) {
    // Prior prediction step
    const predBar = prevVBar[ax];
    const predDelta = cfg.rho * prevDeltaV[ax];
    const totalVarBefore = prevSigma[ax];

    const pSlowPred = Math.max(cfg.qSlow, totalVarBefore * 0.25 + cfg.qSlow);
    const pFastPred = Math.max(cfg.qFast, (cfg.rho * cfg.rho) * totalVarBefore * 0.75 + cfg.qFast);
    const pTotalPred = pSlowPred + pFastPred;

    const r = obsVariance[ax];
    const innovation = z[ax] - (predBar + predDelta);
    const denom = pTotalPred + r;

    // Scalar Kalman gains partitioned by slow/fast variance ratio (ensures vBar stability)
    const kSlow = pSlowPred / denom;
    const kFast = pFastPred / denom;

    const nextBar = clampSigned(predBar + kSlow * innovation);
    const nextDelta = clampSigned(predDelta + kFast * innovation);
    const combined = clampSigned(nextBar + nextDelta);
    const nextVar = clampUnit(((1 - (kSlow + kFast)) * pTotalPred));
    const bandRadius = clampUnit(Math.sqrt(nextVar));

    vBar[ax] = Number(nextBar.toFixed(4));
    deltaV[ax] = Number(nextDelta.toFixed(4));
    vHat[ax] = Number(combined.toFixed(4));
    sigmaDiag[ax] = Number(nextVar.toFixed(4));
    uncertaintyBand[ax] = {
      low: Number(clampSigned(combined - bandRadius).toFixed(4)),
      high: Number(clampSigned(combined + bandRadius).toFixed(4)),
    };
  }

  return {
    userRef: params.userRef,
    vBar,
    deltaV,
    vHat,
    sigmaDiag,
    uncertaintyBand,
    axisSchemaVersion: AXIS_SCHEMA_VERSION,
    crosswalkVersion: CROSSWALK_VERSION,
    baselineSource: params.prevState?.baselineSource ?? "population",
    estimatedAt: params.nowIso ?? new Date().toISOString(),
    exportable: false,
  };
}

/**
 * Converts a DualTimescaleState into the canonical Zod PersonState contract.
 */
export function toPersonStateContract(state: DualTimescaleState): PersonState {
  const axes: PersonState["vector"]["axes"] = {};
  for (const ax of VIBE_12_AXES) {
    axes[ax] = {
      mean: state.vHat[ax],
      sd: Number(Math.sqrt(state.sigmaDiag[ax]).toFixed(4)),
      n: 1,
      source: "fused",
    };
  }

  return {
    userRef: state.userRef,
    vector: {
      axisSchemaVersion: state.axisSchemaVersion,
      domainContext: "person",
      axes,
      conformanceLevel: "L1",
      crosswalkApplied: state.crosswalkVersion ?? undefined,
    },
    vBar: state.vBar,
    deltaV: state.deltaV,
    sigmaDiag: state.sigmaDiag,
    crosswalkVersion: state.crosswalkVersion,
    baselineSource: state.baselineSource,
    estimatedAt: state.estimatedAt,
    exportable: false,
  };
}

export class ConsentScopeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConsentScopeError";
  }
}

/**
 * FWP01 (FV-012): Imports a VBTI baseline only when the `baseline:import` consent scope is granted.
 */
export function importVbtiBaseline(params: {
  userRef: string;
  consentScopes: string[];
  baselineVector: Partial<AxisVector>;
  residualSigma?: Partial<AxisVector>;
  crosswalkVersion?: string;
  nowIso?: string;
}): DualTimescaleState {
  if (!params.consentScopes.includes("baseline:import")) {
    throw new ConsentScopeError("VBTI baseline import requires 'baseline:import' consent scope.");
  }

  const vBar = createZeroAxisVector();
  const deltaV = createZeroAxisVector();
  const sigmaDiag = createConstantAxisVector(0.35);
  const uncertaintyBand = {} as Record<AxisKeyType, { low: number; high: number }>;

  for (const ax of VIBE_12_AXES) {
    if (typeof params.baselineVector[ax] === "number") {
      vBar[ax] = Number(clampSigned(params.baselineVector[ax]!).toFixed(4));
    }
    if (typeof params.residualSigma?.[ax] === "number") {
      sigmaDiag[ax] = Number(clampUnit(params.residualSigma[ax]!).toFixed(4));
    }
    const r = Math.sqrt(sigmaDiag[ax]);
    uncertaintyBand[ax] = {
      low: Number(clampSigned(vBar[ax] - r).toFixed(4)),
      high: Number(clampSigned(vBar[ax] + r).toFixed(4)),
    };
  }

  return {
    userRef: params.userRef,
    vBar,
    deltaV,
    vHat: { ...vBar },
    sigmaDiag,
    uncertaintyBand,
    axisSchemaVersion: AXIS_SCHEMA_VERSION,
    crosswalkVersion: params.crosswalkVersion ?? CROSSWALK_VERSION,
    baselineSource: "vbti_import",
    estimatedAt: params.nowIso ?? new Date().toISOString(),
    exportable: false,
  };
}

/**
 * FWP01 (FV-012): Resets imported baseline upon withdrawal within 24h window.
 */
export function revokeVbtiBaseline(userRef: string, nowIso?: string): DualTimescaleState {
  const vBar = createZeroAxisVector();
  const deltaV = createZeroAxisVector();
  const sigmaDiag = createConstantAxisVector(1.0);
  const uncertaintyBand = {} as Record<AxisKeyType, { low: number; high: number }>;

  for (const ax of VIBE_12_AXES) {
    uncertaintyBand[ax] = { low: -1, high: 1 };
  }

  return {
    userRef,
    vBar,
    deltaV,
    vHat: createZeroAxisVector(),
    sigmaDiag,
    uncertaintyBand,
    axisSchemaVersion: AXIS_SCHEMA_VERSION,
    crosswalkVersion: null,
    baselineSource: "none",
    estimatedAt: nowIso ?? new Date().toISOString(),
    exportable: false,
  };
}

/**
 * Non-clinical forbidden vocabulary groups aligned with docs/v3-aem-affect/contracts/vf/lint_terms.json.
 */
export const FORBIDDEN_AFFECT_TERMS: Record<string, readonly string[]> = {
  deterministic: ["반드시", "틀림없이", "정해진 운명", "피할 수 없다", "확실히 일어난다"],
  fear: ["큰 화", "재앙", "파국", "잃게 된다", "망한다"],
  diagnostic: ["번아웃", "우울증", "불안장애", "공황", "중독", "ADHD"],
  essentializing: ["원래 그런 사람", "타고난 성격", "본래 당신은"],
  relationship_manipulation: ["상대를 ~하게 만들어", "주도권을 잡아", "휘둘리게"],
};

export function lintNonClinicalText(text: string): {
  ok: boolean;
  violations: Array<{ group: string; term: string }>;
} {
  const violations: Array<{ group: string; term: string }> = [];
  const lower = text.toLowerCase();

  for (const [group, terms] of Object.entries(FORBIDDEN_AFFECT_TERMS)) {
    for (const term of terms) {
      if (lower.includes(term.toLowerCase())) {
        violations.push({ group, term });
      }
    }
  }

  return { ok: violations.length === 0, violations };
}
