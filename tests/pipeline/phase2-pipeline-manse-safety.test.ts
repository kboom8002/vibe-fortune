import { describe, test, expect, vi, beforeEach } from "vitest";
import {
  calculateChart,
  calculateAnnualLuck,
  calculateMonthlyLuck,
  formatLocalDateTimeWithIanaOffset,
} from "../../src/lib/manse";
import { DEFAULT_MANSE_POLICY } from "../../src/lib/manse/constants";
import { SentenceSafetyBuffer } from "../../src/lib/safety/stream-buffer";
import { SafetyGateNode, VibeEstimatorNode } from "../../src/lib/agent/graph";
import { loadPrompt, clearPromptCache } from "../../src/lib/agent/prompt-loader";
import { getPromptRegistry } from "../../src/lib/prompt-registry";
import { resetRateLimitStore } from "../../src/lib/auth/guard";
import type { VibeFortuneAgentState } from "../../src/schemas/agent-state.schema";

const mockGetUser = vi.fn();
const mockUpsert = vi.fn(async () => ({ error: null }));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    auth: {
      getUser: mockGetUser,
    },
    from: vi.fn(() => ({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn(async () => ({ data: null, error: null })),
      upsert: mockUpsert,
    })),
  })),
}));

vi.mock("../../src/lib/supabase/db", () => {
  interface MockChain {
    select?: (...args: unknown[]) => MockChain;
    insert?: (...args: unknown[]) => MockChain | Promise<{ error: null }>;
    update?: (...args: unknown[]) => MockChain;
    upsert?: (...args: unknown[]) => MockChain | Promise<{ error: null }>;
    eq: (...args: unknown[]) => MockChain;
    order: (...args: unknown[]) => MockChain;
    limit: (...args: unknown[]) => MockChain;
    single: () => Promise<{ data: null; error: null }>;
    maybeSingle: () => Promise<{ data: null; error: null }>;
    then: (resolve: (val: { data: never[]; error: null; count?: number }) => void) => void;
  }
  const chain: MockChain = {
    eq: () => chain,
    order: () => chain,
    limit: () => chain,
    single: () => Promise.resolve({ data: null, error: null }),
    maybeSingle: () => Promise.resolve({ data: null, error: null }),
    then: (resolve) => resolve({ data: [], error: null }),
  };
  return {
    getDbClient: () => ({
      from: () => ({
        upsert: () => Promise.resolve({ error: null }),
        insert: () => Promise.resolve({ error: null }),
        select: () => chain,
      }),
    }),
    runWithUserDbClient: async (_c: unknown, fn: () => Promise<unknown>) => fn(),
  };
});

describe("Wave 3 (Phase 2): Pipeline Completeness, Manse Precision, Streaming Safety & Prompts", () => {
  beforeEach(() => {
    mockGetUser.mockReset();
    mockUpsert.mockClear();
    resetRateLimitStore();
    clearPromptCache();
  });

  test("P1-03: formatLocalDateTimeWithIanaOffset resolves DST-accurate offsets across timezones", () => {
    expect(formatLocalDateTimeWithIanaOffset("2026-05-01", "14:30:00", "Asia/Seoul")).toBe(
      "2026-05-01T14:30:00+09:00"
    );
    expect(formatLocalDateTimeWithIanaOffset("2026-01-15", "09:00:00", "America/New_York")).toBe(
      "2026-01-15T09:00:00-05:00"
    );
    expect(formatLocalDateTimeWithIanaOffset("2026-07-15", "09:00:00", "America/New_York")).toBe(
      "2026-07-15T09:00:00-04:00"
    );
    expect(formatLocalDateTimeWithIanaOffset("2026-01-15", "09:00:00", "Europe/London")).toBe(
      "2026-01-15T09:00:00+00:00"
    );
    expect(formatLocalDateTimeWithIanaOffset("2026-07-15", "09:00:00", "Europe/London")).toBe(
      "2026-07-15T09:00:00+01:00"
    );
    expect(formatLocalDateTimeWithIanaOffset("2026-05-01", "14:30:00", "UTC")).toBe(
      "2026-05-01T14:30:00Z"
    );
  });

  test("P1-04: Solar term boundaries (Lichun, 절입일), nightZiPolicy, and yearBoundary alter pillars deterministically", () => {
    // Annual luck Lichun transition around Feb 4, 2026
    expect(calculateAnnualLuck({ year: 2026, month: 2, day: 1 }).pillar.label).toBe("乙巳");
    expect(calculateAnnualLuck({ year: 2026, month: 2, day: 10 }).pillar.label).toBe("丙午");
    expect(calculateAnnualLuck(2026).pillar.label).toBe("丙午");

    // Monthly luck 절입일 boundary around Feb 4, 2026
    expect(calculateMonthlyLuck({ year: 2026, month: 2, day: 1 }).pillar.label).toBe("己丑");
    expect(calculateMonthlyLuck({ year: 2026, month: 2, day: 10 }).pillar.label).toBe("庚寅");

    // Night Zi policy at 23:30
    const nextDayChart = calculateChart({
      birthDateTime: "2026-05-01T23:30:00+09:00",
      timezone: "Asia/Seoul",
      gender: "male",
      policy: { ...DEFAULT_MANSE_POLICY, nightZiPolicy: "next_day" },
    });
    const splitMidnightChart = calculateChart({
      birthDateTime: "2026-05-01T23:30:00+09:00",
      timezone: "Asia/Seoul",
      gender: "male",
      policy: { ...DEFAULT_MANSE_POLICY, nightZiPolicy: "split_midnight" },
    });
    expect(nextDayChart.pillars.day.label).toBe("丙子");
    expect(splitMidnightChart.pillars.day.label).toBe("乙亥");

    // Year boundary: Feb 10, 2026 is after Lichun (丙午) but before Lunar New Year (乙巳)
    const lichunChart = calculateChart({
      birthDateTime: "2026-02-10T12:00:00+09:00",
      timezone: "Asia/Seoul",
      policy: { ...DEFAULT_MANSE_POLICY, yearBoundary: "lichun" },
    });
    const lunarNewYearChart = calculateChart({
      birthDateTime: "2026-02-10T12:00:00+09:00",
      timezone: "Asia/Seoul",
      policy: { ...DEFAULT_MANSE_POLICY, yearBoundary: "lunar_new_year" },
    });
    expect(lichunChart.pillars.year.label).toBe("丙午");
    expect(lunarNewYearChart.pillars.year.label).toBe("乙巳");
  });

  test("P1-02: SentenceSafetyBuffer sanitizes deterministic predictions before emitting SSE chunks", () => {
    const buffer = new SentenceSafetyBuffer();

    const step1 = buffer.push("오늘 투자하면 반드시 ");
    expect(step1.emit).toBe("");

    const step2 = buffer.push("성공합니다. ");
    expect(step2.emit).toContain("[구조적 선행 지표로 대체됨]");
    expect(step2.emit).not.toContain("반드시 성공합니다");
    expect(step2.flags.some((f) => f.type === "deterministic_prediction")).toBe(true);

    const step3 = buffer.push("가벼운 산책으로 리듬을 조율해 보세요");
    const flushed = buffer.flush();
    expect(step3.emit + flushed.emit).toContain("가벼운 산책으로 리듬을 조율해 보세요");
  });

  test("P1-02: SafetyGateNode detects crisis language inside vibeCheckIn.oneLineEvent when userMessage is empty", async () => {
    const state: VibeFortuneAgentState = {
      userId: "local-user",
      requestId: "req-safe-oneline",
      input: {
        forecastScope: "daily",
        timezone: "Asia/Seoul",
      },
      vibeCheckIn: {
        id: "v-1",
        userId: "local-user",
        valence: 2,
        arousal: 8,
        energy: 2,
        focus: 3,
        socialLoad: 6,
        oneLineEvent: "요즘 너무 힘들어서 자살 생각만 나요.",
        createdAt: new Date().toISOString(),
      },
      safetyFlags: [],
      warnings: [],
      errors: [],
      runtime: {
        provider: "mock",
        startedAt: new Date().toISOString(),
        nodeHistory: [],
        retryCount: 0,
      },
    };

    const res = await SafetyGateNode(state);
    expect(res.errors?.some((e) => e.code === "SAFETY_BLOCKED")).toBe(true);
    expect(res.safetyFlags?.some((f) => f.type === "self_harm" && f.action === "blocked")).toBe(true);
  });

  test("P1-08: VibeEstimatorNode does not penalize whatIDeferred === 'N/A' or '없음'", async () => {
    const makeState = (whatIDeferred: string): VibeFortuneAgentState => ({
      userId: "local-user",
      requestId: "req-vibe-est",
      input: {
        forecastScope: "daily",
        timezone: "Asia/Seoul",
      },
      recentVibes: [
        {
          id: "v-prev",
          userId: "local-user",
          valence: 5,
          arousal: 5,
          energy: 6,
          focus: 6,
          socialLoad: 5,
          createdAt: new Date().toISOString(),
        },
      ],
      recentRunReceipts: [
        {
          id: "r1",
          userId: "local-user",
          forecastOutputId: "f1",
          whatIDid: "핵심 작업 완수",
          whyIChoseIt: "우선순위 정렬",
          whatAIHelped: "정리",
          myJudgment: "좋음",
          whatIDeferred,
          whatILearned: "집중 유지",
          nextAction: "계속 진행",
          createdAt: new Date().toISOString(),
        },
      ],
      safetyFlags: [],
      warnings: [],
      errors: [],
      runtime: {
        provider: "mock",
        startedAt: new Date().toISOString(),
        nodeHistory: [],
        retryCount: 0,
      },
    });

    const noDeferNa = await VibeEstimatorNode(makeState("N/A"));
    const noDeferKo = await VibeEstimatorNode(makeState("없음"));
    const realDeferRes = await VibeEstimatorNode(makeState("계약 검토 내일로 미룸"));
    expect(noDeferNa.estimatedVibe!.focus).toBeGreaterThan(realDeferRes.estimatedVibe!.focus);
    expect(noDeferKo.estimatedVibe).toMatchObject({
      valence: noDeferNa.estimatedVibe!.valence,
      arousal: noDeferNa.estimatedVibe!.arousal,
      energy: noDeferNa.estimatedVibe!.energy,
      focus: noDeferNa.estimatedVibe!.focus,
      socialLoad: noDeferNa.estimatedVibe!.socialLoad,
    });
  });

  test("P1-06: PUT /api/profile/personal-context authenticates, normalizes legacy context, and upserts", async () => {
    const { PUT } = await import("@/app/api/profile/personal-context/route");

    mockGetUser.mockResolvedValueOnce({ data: { user: null }, error: null });
    const unauthRes = await PUT(
      new Request("http://localhost:3000/api/profile/personal-context", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ occupation: "Engineer" }),
      })
    );
    expect(unauthRes.status).toBe(401);

    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "66666666-6666-4666-8666-666666666666", is_anonymous: false } },
      error: null,
    });
    const okRes = await PUT(
      new Request("http://localhost:3000/api/profile/personal-context", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          occupation: "Founder",
          careerStage: "entry",
          healthConcerns: "수면 부족",
        }),
      })
    );
    expect(okRes.status).toBe(200);
    const json = await okRes.json();
    expect(json.success).toBe(true);
    expect(json.personalContext.careerStage).toBe("early");
    expect(json.personalContext.healthConcern).toBe("수면 부족");
    expect(mockUpsert).toHaveBeenCalledTimes(1);
  });

  test("P2-01 & P2-04: Unified prompt registry loads all 14 prompt files", () => {
    const registry = getPromptRegistry();
    const expectedIds = [
      "system",
      "concept_canonicalizer",
      "risk_vectorizer",
      "policy_binder",
      "forecast_writer",
      "safety_reviewer",
      "run_receipt_summarizer",
      "eval_judge",
      "vibe_rewriter",
      "vibe_estimator",
      "weekly_forecast_writer",
      "monthly_forecast_writer",
      "lifetime_fortune_writer",
      "vibe_prescription",
    ];
    for (const id of expectedIds) {
      expect(registry.has(id)).toBe(true);
      const content = loadPrompt(id);
      expect(content.length).toBeGreaterThan(20);
    }
  });
});
