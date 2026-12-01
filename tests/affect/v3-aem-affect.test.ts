import { describe, expect, test, vi } from "vitest";
import fs from "fs";
import path from "path";
import {
  AXIS_SCHEMA_VERSION,
  ConsentScopeError,
  checkInTo12AxisObservation,
  createZeroAxisVector,
  importVbtiBaseline,
  lintNonClinicalText,
  revokeVbtiBaseline,
  stepDualTimescaleKalman,
  toPersonStateContract,
} from "@/lib/affect/kalman-person-state";
import {
  selectDeterministicPrescriptions,
  type RegistryStimulusCandidate,
} from "@/lib/affect/sensory-prescription";
import {
  aggregateGroupEffectRelease,
  createEffectObservation,
  estimateUserEffectMatrix,
  getTopPersonalEffects,
  orderCandidatesThompson,
} from "@/lib/affect/effect-matrix";
import {
  assignHf1WeeklyArms,
  computeHf1Comparison,
  maskContextTensorForHf1,
} from "@/lib/affect/hf1-experiment";
import { ContextTensorSchema } from "@/schemas/context-tensor.schema";
import { PersonStateSchema } from "@/schemas/person-state.schema";
import { SensoryPrescriptionV2Schema } from "@/schemas/sensory-prescription-v2.schema";

vi.mock("@/lib/auth/guard", () => ({
  requireAuthenticatedUser: vi.fn(async () => ({
    ok: true,
    user: {
      id: "77777777-7777-4777-8777-777777777777",
      is_anonymous: false,
    },
    isAnonymous: false,
    markAnonymousTrialUsed: vi.fn(),
    supabase: {
      from: () => ({
        insert: () => ({
          select: () => ({
            single: async () => ({
              data: {
                id: "88888888-4888-8888-8888-888888888888",
                event_type: "confirm",
                occurred_at: "2026-12-01T00:00:00.000Z",
              },
              error: null,
            }),
          }),
        }),
      }),
    },
  })),
}));

describe("Wave 4 (v3-aem-affect FWP01-FWP04 & Strict Isolation)", () => {
  test("FWP01 (FV-010/011/012): Dual-timescale Kalman keeps vBar stable, enforces consent & exportable=false", () => {
    const firstObs = checkInTo12AxisObservation({
      valence: 8,
      arousal: 7,
      energy: 6,
      focus: 8,
      socialLoad: 3,
    });
    expect(firstObs.obsVariance.v3).toBe(1.0); // unmapped axis preserves high variance
    expect(firstObs.obsVariance.v1).toBeLessThan(1.0);

    let state = stepDualTimescaleKalman({
      userRef: "user-kalman-1",
      checkIn: { valence: 7, arousal: 5, energy: 7, focus: 7, socialLoad: 4 },
    });
    const stableBars: number[] = [state.vBar.v1];

    // Alternate sharp daily transient spikes while keeping baseline anchored
    for (let i = 0; i < 6; i++) {
      state = stepDualTimescaleKalman({
        userRef: "user-kalman-1",
        prevState: state,
        checkIn: {
          valence: i % 2 === 0 ? 10 : 2,
          arousal: i % 2 === 0 ? 9 : 2,
          energy: 6,
          focus: 6,
          socialLoad: 5,
        },
      });
      stableBars.push(state.vBar.v1);
    }

    const maxBarDrift = Math.max(...stableBars.map((b) => Math.abs(b - stableBars[0])));
    expect(maxBarDrift).toBeLessThan(0.35); // q_slow << q_fast keeps vBar smooth
    expect(state.exportable).toBe(false);
    expect(state.axisSchemaVersion).toBe(AXIS_SCHEMA_VERSION);
    expect(() => PersonStateSchema.parse(toPersonStateContract(state))).not.toThrow();

    // Consent scope check for VBTI baseline import
    expect(() =>
      importVbtiBaseline({
        userRef: "user-kalman-1",
        consentScopes: ["profile:read"],
        baselineVector: { v1: 0.4 },
      })
    ).toThrow(ConsentScopeError);

    const imported = importVbtiBaseline({
      userRef: "user-kalman-1",
      consentScopes: ["baseline:import"],
      baselineVector: { v1: 0.45, s1: 0.3 },
    });
    expect(imported.baselineSource).toBe("vbti_import");
    expect(imported.vBar.v1).toBe(0.45);

    const revoked = revokeVbtiBaseline("user-kalman-1");
    expect(revoked.baselineSource).toBe("none");
    expect(revoked.vBar.v1).toBe(0);
    expect(revoked.sigmaDiag.v1).toBe(1.0);
  });

  test("FWP01/02 Non-clinical linter blocks diagnostic, deterministic, fear, essentializing, and manipulation terms", () => {
    const clean = lintNonClinicalText(
      "오늘 각성도가 높아 짧은 집중 블록과 조용한 휴식을 권장합니다."
    );
    expect(clean.ok).toBe(true);

    const dirty = lintNonClinicalText(
      "번아웃 증상이며 내일 반드시 파국이 찾아오고 원래 그런 사람입니다."
    );
    expect(dirty.ok).toBe(false);
    expect(dirty.violations.map((v) => v.group)).toEqual(
      expect.arrayContaining(["diagnostic", "deterministic", "fear", "essentializing"])
    );
  });

  test("FWP02 (FV-020 ~ FV-024): Deterministic L2+ prescription filter, hard constraints, legacy fallback, and confirmation gate", async () => {
    const personState = stepDualTimescaleKalman({
      userRef: "user-rx-1",
      checkIn: { valence: 4, arousal: 8, energy: 3, focus: 5, socialLoad: 7 },
    });

    const nowIso = "2026-12-01T23:00:00+09:00";
    const candidates: RegistryStimulusCandidate[] = [
      {
        stimulusRef: "stim-l1-leak",
        label: "L1 설계자극",
        modality: "audio",
        conformanceLevel: "L1",
        raterCount: 50,
        mean: { v2: -0.4, d2: 0.5 },
      },
      {
        stimulusRef: "stim-llm-leak",
        label: "LLM 추론자극",
        modality: "audio",
        conformanceLevel: "llm",
        raterCount: 40,
        mean: { v2: -0.4, d2: 0.5 },
      },
      {
        stimulusRef: "stim-night-high-arousal",
        label: "강렬한 일렉트로닉",
        modality: "audio",
        conformanceLevel: "L2",
        raterCount: 25,
        mean: { v2: 0.65, d2: 0.2 }, // excluded after 22:00
      },
      {
        stimulusRef: "stim-declined-recent",
        label: "라벤더 디퓨저",
        modality: "scent",
        conformanceLevel: "L2",
        raterCount: 30,
        mean: { v2: -0.35, d2: 0.4 },
      },
      {
        stimulusRef: "stim-safe-l2",
        label: "따뜻한 우롱차와 로파이",
        modality: "audio",
        conformanceLevel: "L2",
        raterCount: 38,
        mean: { v2: -0.4, d2: 0.45, s2: -0.25 },
      },
      {
        stimulusRef: "stim-safe-l3",
        label: "2700K 스탠드 조명",
        modality: "light",
        conformanceLevel: "L3",
        raterCount: 22,
        mean: { v2: -0.3, d2: 0.4, s2: -0.3 },
      },
    ];

    const rx = selectDeterministicPrescriptions({
      actionPolicyRef: "ap-1",
      mode: "Recovery",
      personState,
      candidates,
      context: {
        localHour: 23,
        nowIso,
        declinedStimuli: [
          {
            stimulusRef: "stim-declined-recent",
            declinedAtIso: "2026-11-29T10:00:00+09:00", // within 7 days
          },
        ],
      },
    });

    expect(() => SensoryPrescriptionV2Schema.parse(rx)).not.toThrow();
    expect(rx.targetVector.conformanceLevel).toBe("L1");
    expect(new Set(rx.candidates.map((c) => c.stimulusRef))).toEqual(
      new Set(["stim-safe-l2", "stim-safe-l3"])
    );
    expect(rx.candidates[0].energy!).toBeLessThanOrEqual(rx.candidates[1].energy!);
    for (const c of rx.candidates) {
      expect(["L2", "L3"]).toContain(c.conformanceLevel);
      expect(c.explanation.axes.length).toBeLessThanOrEqual(3);
      expect(lintNonClinicalText(c.explanation.text).ok).toBe(true);
    }

    // Legacy fallback when zero candidates match
    const emptyRx = selectDeterministicPrescriptions({
      actionPolicyRef: "ap-2",
      mode: "Recovery",
      personState,
      candidates: [],
      context: { nowIso },
    });
    expect(emptyRx.candidates).toHaveLength(0);
    expect(emptyRx.legacyText?.ritual).toBeTruthy();

    // Confirmation gate route never mutates person_states
    const { POST } = await import("@/app/api/affect/prescriptions/route");
    const confirmRes = await POST(
      new Request("http://localhost:3000/api/affect/prescriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventType: "confirm",
          prescriptionRef: "99999999-9999-4999-8999-999999999999",
          stimulusRef: "stim-safe-l2",
          occurredAt: "2026-12-01T00:00:00.000Z",
          preferenceDelta: { v2: -0.1 },
        }),
      })
    );
    expect(confirmRes.status).toBe(200);
    const confirmJson = await confirmRes.json();
    expect(confirmJson.personStateMutated).toBe(false);
  });

  test("FWP03 (FV-030 ~ FV-034): 24-36h observation gate, n<5 prior dominance, Thompson <=1/3 exploration, k>=20 anonymous release", () => {
    const before = { ...createZeroAxisVector(), v2: 0.5 };
    const after = { ...createZeroAxisVector(), v2: -0.2 };

    // Outside 24-36h window -> null
    expect(
      createEffectObservation({
        prescriptionRef: "rx-1",
        stimulusRef: "s1",
        vHatBefore: before,
        vHatAfter: after,
        hoursBetween: 12,
        confirmed: true,
      })
    ).toBeNull();

    const validObs1 = createEffectObservation({
      prescriptionRef: "rx-1",
      stimulusRef: "s1",
      vHatBefore: before,
      vHatAfter: after,
      hoursBetween: 26,
      confirmed: true,
    })!;
    expect(validObs1).not.toBeNull();

    // n < 5 keeps priorWeight > dataWeight
    const matrix = estimateUserEffectMatrix({
      observations: [validObs1, validObs1, validObs1], // n = 3 < 5
      groupPriorMean: { s1: { v2: -0.1 } },
    });
    expect(matrix.s1.n).toBe(3);
    expect(matrix.s1.priorWeight).toBeGreaterThan(matrix.s1.dataWeight);

    // Thompson cap <= 1/3 for 6 candidates (maxExploratoryAllowed === 2)
    const ranked = orderCandidatesThompson({
      stimulusRefs: ["s1", "s2", "s3", "s4", "s5", "s6"],
      userMatrix: matrix,
      targetDelta: { v2: -0.4 },
      seed: "seed-42",
    });
    expect(ranked.ordered).toHaveLength(6);
    expect(ranked.maxExploratoryAllowed).toBe(2);
    expect(ranked.exploratoryCount).toBeLessThanOrEqual(ranked.ordered.length / 3);

    // k < 20 release suppressed
    const smallSamples = Array.from({ length: 19 }, (_, idx) => ({
      pseudoUserId: `anon-${idx}`,
      meanDelta: { v2: -0.2 },
    }));
    expect(
      aggregateGroupEffectRelease({ stimulusRef: "s1", userSamples: smallSamples })
    ).toBeNull();

    const fullSamples = [
      ...smallSamples,
      { pseudoUserId: "anon-19", meanDelta: { v2: -0.2 } },
    ];
    const release = aggregateGroupEffectRelease({
      stimulusRef: "s1",
      userSamples: fullSamples,
    });
    expect(release).not.toBeNull();
    expect(release!.userCount).toBe(20);
    expect(JSON.stringify(release)).not.toContain("anon-");

    const topPersonal = getTopPersonalEffects(matrix, 3);
    expect(topPersonal.disclaimer).toContain("인과 주장이 아닙니다");
  });

  test("FWP04 (FV-040 ~ FV-043) & Isolation: balanced HF1 arms, ContextTensor chart masking, deltaR2/AIC, zero research.* under src/", () => {
    const arms = assignHf1WeeklyArms("subject-abc", 8);
    expect(arms).toHaveLength(8);
    const withPriorCount = arms.filter((a) => a.arm === "with_prior").length;
    const maskedCount = arms.filter((a) => a.arm === "masked").length;
    expect(withPriorCount).toBe(4);
    expect(maskedCount).toBe(4);

    const tensor = ContextTensorSchema.parse({
      id: "11111111-1111-4111-8111-111111111111",
      userId: "22222222-2222-4222-8222-222222222222",
      forecastRequestId: "33333333-3333-4333-8333-333333333333",
      domainAxis: ["business_finance"],
      userStateAxis: { valence: 6, arousal: 5, energy: 7, focus: 7, socialLoad: 4 },
      riskAxis: [],
      intentAxis: [],
      evidenceAxis: ["syncScore:82", "dominantVibeElement:fire", "completionRate:0.8"],
      temporalAxis: {
        majorLuck: "甲子",
        annualLuck: "丙午",
        monthlyLuck: "己亥",
        dailyLuck: "乙卯",
      },
      channelAxis: "daily_board",
      createdAt: "2026-12-01T00:00:00.000Z",
    });

    const maskedTensor = maskContextTensorForHf1(tensor, "masked");
    expect(maskedTensor.temporalAxis).toEqual({});
    expect(maskedTensor.evidenceAxis).toEqual(["completionRate:0.8"]);
    expect(maskedTensor.userStateAxis).toEqual(tensor.userStateAxis);

    const comp = computeHf1Comparison({
      actuals: [1, 2, 3, 4, 5],
      stateOnlyPreds: [1.5, 2.2, 2.8, 3.5, 4.4],
      statePlusPriorPreds: [1.05, 1.98, 3.02, 4.01, 4.95],
    });
    expect(comp.r2StatePlusPrior).toBeGreaterThan(comp.r2StateOnly);
    expect(comp.deltaR2).toBeGreaterThan(0);
    expect(comp.deltaAIC).toBeGreaterThan(0);

    // Static isolation check: zero "research." schema references anywhere inside src/
    const srcRoot = path.resolve(process.cwd(), "src");
    const stack = [srcRoot];
    const hits: string[] = [];
    while (stack.length > 0) {
      const dir = stack.pop()!;
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          stack.push(full);
        } else if (entry.isFile() && /\.(ts|tsx|js|jsx|mjs)$/.test(entry.name)) {
          const content = fs.readFileSync(full, "utf8");
          if (/\bresearch\./i.test(content)) {
            hits.push(full);
          }
        }
      }
    }
    expect(hits).toEqual([]);
  });
});
