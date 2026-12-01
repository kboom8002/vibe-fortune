import type { AxisKeyType } from "@/schemas/person-state.schema";
import type { EffectObservation } from "@/schemas/sensory-prescription-v2.schema";
import {
  AXIS_SCHEMA_VERSION,
  createZeroAxisVector,
  VIBE_12_AXES,
  type AxisVector,
} from "./kalman-person-state";

export interface StimulusPosterior {
  stimulusRef: string;
  n: number;
  meanDelta: AxisVector;
  variance: AxisVector;
  priorWeight: number;
  dataWeight: number;
}

export interface GroupEffectRelease {
  stimulusRef: string;
  userCount: number;
  meanDelta: AxisVector;
  variance: AxisVector;
  axisSchemaVersion: string;
}

/**
 * FWP03 (FV-030): Creates an EffectObservation strictly within the 24-36h window
 * following a prescription check-in. Returns null outside that window.
 */
export function createEffectObservation(params: {
  prescriptionRef: string;
  stimulusRef: string;
  vHatBefore: Record<string, number>;
  vHatAfter?: Record<string, number> | null;
  hoursBetween: number;
  receiptCompleted?: boolean;
  feedbackRating?: number | null;
  confirmed: boolean;
}): EffectObservation | null {
  if (
    !Number.isFinite(params.hoursBetween) ||
    params.hoursBetween < 24 ||
    params.hoursBetween > 36
  ) {
    return null;
  }

  return {
    prescriptionRef: params.prescriptionRef,
    stimulusRef: params.stimulusRef,
    vHatBefore: params.vHatBefore,
    vHatAfter: params.vHatAfter ?? null,
    hoursBetween: params.hoursBetween,
    receiptCompleted: params.receiptCompleted,
    feedbackRating: params.feedbackRating ?? null,
    confirmed: params.confirmed,
    axisSchemaVersion: AXIS_SCHEMA_VERSION,
  };
}

/**
 * FWP03 (FV-031 / T-F12): Conjugate Gaussian Bayesian update of per-stimulus effect B_u.
 * With priorVar = 0.25 and obsVar = 0.75 (effective prior strength = 5 -> ratio 1:5),
 * n < 5 guarantees priorWeight > dataWeight (prior remains dominant).
 */
export function estimateUserEffectMatrix(params: {
  observations: EffectObservation[];
  groupPriorMean?: Partial<Record<string, Partial<AxisVector>>>;
  priorVar?: number;
  obsVar?: number;
}): Record<string, StimulusPosterior> {
  const priorVar = params.priorVar ?? 0.2;
  const obsVar = params.obsVar ?? 1.0; // obsVar / priorVar = 5 => for n < 5, priorWeight > 0.5
  const byStimulus = new Map<string, EffectObservation[]>();

  for (const obs of params.observations) {
    if (!obs.confirmed || !obs.vHatAfter) continue;
    const list = byStimulus.get(obs.stimulusRef) ?? [];
    list.push(obs);
    byStimulus.set(obs.stimulusRef, list);
  }

  const out: Record<string, StimulusPosterior> = {};

  for (const [stimulusRef, obsList] of byStimulus.entries()) {
    const n = obsList.length;
    const priorPrecision = 1 / priorVar;
    const dataPrecision = n / obsVar;
    const totalPrecision = priorPrecision + dataPrecision;

    const priorWeight = Number((priorPrecision / totalPrecision).toFixed(4));
    const dataWeight = Number((dataPrecision / totalPrecision).toFixed(4));

    const meanDelta = createZeroAxisVector();
    const variance = createZeroAxisVector();
    const priorForStimulus = params.groupPriorMean?.[stimulusRef] ?? {};

    for (const ax of VIBE_12_AXES) {
      const priorMu = priorForStimulus[ax] ?? 0;
      const sampleDiffs = obsList.map(
        (o) => (o.vHatAfter?.[ax] ?? 0) - (o.vHatBefore[ax] ?? 0)
      );
      const sampleMean =
        sampleDiffs.reduce((acc, v) => acc + v, 0) / Math.max(1, n);

      const postMu = (priorPrecision * priorMu + dataPrecision * sampleMean) / totalPrecision;
      const postVar = 1 / totalPrecision;

      meanDelta[ax] = Number(Math.max(-1, Math.min(1, postMu)).toFixed(4));
      variance[ax] = Number(postVar.toFixed(4));
    }

    out[stimulusRef] = {
      stimulusRef,
      n,
      meanDelta,
      variance,
      priorWeight,
      dataWeight,
    };
  }

  return out;
}

/**
 * Deterministic seeded Box-Muller normal sample for reproducible Thompson sampling tests.
 */
function seededNormal(seedStr: string, step: number): number {
  let h = 2166136261;
  const full = `${seedStr}:${step}`;
  for (let i = 0; i < full.length; i++) {
    h ^= full.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const u1 = Math.max(1e-6, ((h >>> 0) % 10000) / 10000);
  h = Math.imul(h ^ 0x9e3779b9, 16777619);
  const u2 = ((h >>> 0) % 10000) / 10000;
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

/**
 * FWP03 (FV-033 / T-F13): Thompson sampling candidate ordering with strict <= 1/3 exploration cap.
 * At least `ceil(2k/3)` slots follow greedy posterior mean utility; at most `floor(k/3)` slots
 * may come from posterior sampling exploration.
 */
export function orderCandidatesThompson(params: {
  stimulusRefs: string[];
  userMatrix: Record<string, StimulusPosterior>;
  targetDelta: Partial<AxisVector>;
  seed?: string;
}): { ordered: string[]; exploratoryCount: number; maxExploratoryAllowed: number } {
  const refs = [...params.stimulusRefs];
  if (refs.length === 0) {
    return { ordered: [], exploratoryCount: 0, maxExploratoryAllowed: 0 };
  }

  const targetAxes = Object.entries(params.targetDelta).filter(
    ([, v]) => typeof v === "number" && v !== 0
  ) as Array<[AxisKeyType, number]>;

  const scoreMean = (ref: string): number => {
    const post = params.userMatrix[ref];
    if (!post) return 0;
    return targetAxes.reduce(
      (sum, [ax, w]) => sum + post.meanDelta[ax] * Math.sign(w),
      0
    );
  };

  const scoreThompson = (ref: string, idx: number): number => {
    const post = params.userMatrix[ref];
    const seed = params.seed ?? "default-thompson";
    return targetAxes.reduce((sum, [ax, w], axIdx) => {
      const mu = post?.meanDelta[ax] ?? 0;
      const sd = Math.sqrt(post?.variance[ax] ?? 0.25);
      const draw = mu + sd * seededNormal(seed, idx * 13 + axIdx);
      return sum + draw * Math.sign(w);
    }, 0);
  };

  const exploitRanked = [...refs].sort((a, b) => scoreMean(b) - scoreMean(a));
  const thompsonRanked = [...refs]
    .map((ref, idx) => ({ ref, score: scoreThompson(ref, idx) }))
    .sort((a, b) => b.score - a.score)
    .map((x) => x.ref);

  const maxExploratoryAllowed = Math.floor(refs.length / 3);
  const exploitQuota = refs.length - maxExploratoryAllowed;

  const chosen = new Set<string>();
  const ordered: string[] = [];

  for (const ref of exploitRanked) {
    if (ordered.length >= exploitQuota) break;
    chosen.add(ref);
    ordered.push(ref);
  }

  let exploratoryCount = 0;
  for (const ref of thompsonRanked) {
    if (chosen.has(ref)) continue;
    chosen.add(ref);
    ordered.push(ref);
    if (exploratoryCount < maxExploratoryAllowed) {
      exploratoryCount++;
    }
  }

  return { ordered, exploratoryCount, maxExploratoryAllowed };
}

/**
 * FWP03 (FV-032 / T-F6): Aggregates group-level B_0 release only when k >= 20 distinct users.
 * Strips all user/birth/chart identifiers.
 */
export function aggregateGroupEffectRelease(params: {
  stimulusRef: string;
  userSamples: Array<{ pseudoUserId: string; meanDelta: Partial<AxisVector> }>;
  minK?: number;
}): GroupEffectRelease | null {
  const minK = params.minK ?? 20;
  const byUser = new Map<string, Partial<AxisVector>>();
  for (const s of params.userSamples) {
    byUser.set(s.pseudoUserId, s.meanDelta);
  }

  if (byUser.size < minK) {
    return null;
  }

  const values = Array.from(byUser.values());
  const k = values.length;
  const meanDelta = createZeroAxisVector();
  const variance = createZeroAxisVector();

  for (const ax of VIBE_12_AXES) {
    const nums = values.map((v) => v[ax] ?? 0);
    const mean = nums.reduce((a, b) => a + b, 0) / k;
    const varVal = nums.reduce((a, b) => a + (b - mean) ** 2, 0) / k;
    meanDelta[ax] = Number(mean.toFixed(4));
    variance[ax] = Number(varVal.toFixed(4));
  }

  return {
    stimulusRef: params.stimulusRef,
    userCount: k,
    meanDelta,
    variance,
    axisSchemaVersion: AXIS_SCHEMA_VERSION,
  };
}

/**
 * FWP03 (FV-034): User-facing summary of top personal stimuli in last 30 days.
 */
export function getTopPersonalEffects(
  userMatrix: Record<string, StimulusPosterior>,
  limit = 3
): {
  items: Array<{ stimulusRef: string; n: number; score: number }>;
  disclaimer: string;
} {
  const items = Object.values(userMatrix)
    .map((entry) => {
      const magnitude = VIBE_12_AXES.reduce(
        (acc, ax) => acc + Math.abs(entry.meanDelta[ax]),
        0
      );
      return {
        stimulusRef: entry.stimulusRef,
        n: entry.n,
        score: Number(magnitude.toFixed(3)),
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  return {
    items,
    disclaimer: "효과는 체크인 변화 기준이며 인과 주장이 아닙니다.",
  };
}
