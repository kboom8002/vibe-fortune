import { describe, it, expect } from "vitest";
import { calculateChart } from "@/lib/manse";
import { buildB2LClassicalGroundingContext } from "@/lib/agent/b2l-canon-bridge";
import { buildRAGContext, formatRAGContextForPrompt } from "@/lib/agent/rag-context";

describe("Day Master Strength & 3-Classics YongSin Calculations (B2L B21·G04 Synergy)", () => {
  it("should correctly compute strength, yongSin, johuYongSin, sangSin, and classicalAnchorUri for a known birth datetime", () => {
    const chart = calculateChart({
      birthDateTime: "1990-05-01T14:30:00+09:00",
      timezone: "Asia/Seoul",
      gender: "male",
    });

    expect(chart.dayMaster.strength).toBeDefined();
    expect(chart.dayMaster.strength?.score).toBeGreaterThan(0);
    expect(["strong", "weak", "balanced"]).toContain(chart.dayMaster.strength?.judgment);
    expect(chart.dayMaster.yongSin).toBeDefined();
    expect(["wood", "fire", "earth", "metal", "water"]).toContain(chart.dayMaster.yongSin);

    // 3-Classics YongSin extensions (궁통보감 조후용신 & 자평진전 상신)
    expect(chart.dayMaster.johuYongSin).toBeDefined();
    expect(["wood", "fire", "earth", "metal", "water"]).toContain(chart.dayMaster.johuYongSin);
    expect(chart.dayMaster.sangSin).toBeDefined();
    expect(["wood", "fire", "earth", "metal", "water"]).toContain(chart.dayMaster.sangSin);
    expect(chart.dayMaster.climateSeasonLabel).toBeTruthy();
    expect(chart.dayMaster.classicalAnchorUri).toMatch(/^b2l:\/\/atom\/B21\/Q-mgl-/);
  });

  it("should build B2L Classical Grounding Context and inject into RAG prompt with Stop-Rule protection", () => {
    const chart = calculateChart({
      birthDateTime: "1990-01-15T09:00:00+09:00",
      timezone: "Asia/Seoul",
      gender: "female",
    });

    const b2lCtx = buildB2LClassicalGroundingContext({
      chart,
      vibe: { valence: 4, arousal: 8, energy: 2, focus: 3, socialLoad: 8, sleepHours: 3.5 },
      riskVector: {
        burnout: 0.78,
        overextension: 0.65,
        scopeLeak: 0.3,
        overclaim: 0.2,
        emotionalOverreaction: 0.4,
        primaryRisk: "burnout",
      },
      policyMode: "Recovery",
      currentFocus: "health_recovery",
      fortuneQueryCountToday: 3,
      divineKillers: [{ type: "역마살", position: "year" }],
    });

    expect(b2lCtx.canonId).toBe("canon:b2l/B21");
    expect(b2lCtx.genesisTwinId).toBe("canon:b2l/G04");
    expect(b2lCtx.anchorUri).toMatch(/^b2l:\/\/atom\/B21\/Q-mgl-/);
    expect(b2lCtx.divineKillerReframeNotesKo.length).toBeGreaterThan(0);
    expect(b2lCtx.threeMinuteRitualKo).toContain("3분");
    expect(b2lCtx.stopRuleTriggered).toBe(true);
    expect(b2lCtx.stopRuleGuardKo).toContain("StopRule");

    const ragCtx = buildRAGContext({
      recentForecasts: [],
      recentVibes: [],
      recentReceipts: [],
      chart,
      currentVibe: { valence: 4, arousal: 8, energy: 2, focus: 3, socialLoad: 8, sleepHours: 3.5 },
      policyMode: "Recovery",
      currentFocus: "health_recovery",
      divineKillers: [{ type: "역마살", position: "year" }],
    });

    expect(ragCtx.b2lClassicalGrounding).toBeDefined();
    const promptStr = formatRAGContextForPrompt(ragCtx);
    expect(promptStr).toContain("B2L Living Canon B21·G04");
    expect(promptStr).toContain("b2l://atom/B21/");
  });
});
