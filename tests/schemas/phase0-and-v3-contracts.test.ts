import fs from "fs";
import path from "path";
import { describe, test, expect, vi, afterEach } from "vitest";
import {
  normalizePersonalContext,
  PersonalContextSchema,
} from "../../src/schemas/personal-context.schema";
import { DailyForecastRequestSchema } from "../../src/schemas/api-contracts.schema";
import { VibeCheckInSchema } from "../../src/schemas/vibe-checkin.schema";
import { RiskVectorSchema } from "../../src/schemas/risk-vector.schema";
import { PersonStateSchema, VibeVectorV2 } from "../../src/schemas/person-state.schema";
import {
  SensoryPrescriptionV2Schema,
  PrescriptionEventSchema,
  EffectObservationSchema,
} from "../../src/schemas/sensory-prescription-v2.schema";
import {
  DEFAULT_OPENAI_MODEL,
  DEFAULT_GOOGLE_MODEL,
  normalizeProviderKey,
  resolveDefaultModelForProvider,
  resolveProviderAndModel,
} from "../../src/lib/llm/provider";
import { runAgentWorkflow } from "../../src/lib/agent/graph";
import type { VibeFortuneAgentState } from "../../src/schemas/agent-state.schema";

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
  };
});

const ROOT_DIR = path.resolve(__dirname, "../..");

function readJsonFixture(relPath: string): unknown {
  return JSON.parse(fs.readFileSync(path.join(ROOT_DIR, relPath), "utf8"));
}

function collectSourceFiles(dir: string, exts = [".ts", ".tsx"]): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectSourceFiles(full, exts));
    } else if (exts.some((e) => entry.name.endsWith(e))) {
      out.push(full);
    }
  }
  return out;
}

describe("Phase 0 Regression & v3-aem-affect FWP00 Contracts", () => {
  const envSnapshot = { ...process.env };

  afterEach(() => {
    process.env = { ...envSnapshot };
  });

  test("P0-01: DomainForecast output in daily workflow always populates safe arrays for DomainForecastCard", async () => {
    const initialState: VibeFortuneAgentState = {
      userId: "00000000-0000-0000-0000-000000000001",
      requestId: "00000000-0000-0000-0000-000000000002",
      input: {
        forecastScope: "daily",
        targetDate: "2026-12-01",
        timezone: "Asia/Seoul",
        currentFocus: "business_finance",
        focusAxes: ["business_finance"],
      },
      birthProfile: {
        id: "00000000-0000-0000-0000-000000000003",
        userId: "00000000-0000-0000-0000-000000000001",
        name: "Test User",
        birthDateTime: "1992-03-15T10:30:00+09:00",
        timezone: "Asia/Seoul",
        gender: "female",
        calculationPolicy: {
          yearBoundary: "lichun",
          monthBoundary: "solar_terms",
          dayEpoch: "verified_jdn_epoch",
          hourPolicy: "standard_2h",
          nightZiPolicy: "disabled",
          trueSolarTime: false,
          majorLuckDirectionRule: "gender_yinyang_year_stem",
          majorLuckStartRule: "days_to_jieqi_divide_by_3",
          policyName: "standard_kr",
        },
        createdAt: "2026-12-01T00:00:00.000Z",
        updatedAt: "2026-12-01T00:00:00.000Z",
      },
      vibeCheckIn: {
        id: "00000000-0000-0000-0000-000000000004",
        userId: "00000000-0000-0000-0000-000000000001",
        valence: 6,
        arousal: 5,
        energy: 7,
        focus: 7,
        socialLoad: 4,
        createdAt: "2026-12-01T00:00:00.000Z",
      },
      safetyFlags: [],
      warnings: [],
      errors: [],
      runtime: {
        provider: "mock",
        startedAt: "2026-12-01T00:00:00.000Z",
        nodeHistory: [],
        retryCount: 0,
      },
    };

    const finalState = await runAgentWorkflow(initialState);
    const domainForecasts = (finalState.richOutput?.domainForecasts || []) as Array<Record<string, unknown>>;
    expect(domainForecasts.length).toBe(6);

    for (const df of domainForecasts) {
      expect(typeof df.narrative).toBe("string");
      expect((df.narrative as string).length).toBeGreaterThan(20);
      expect(typeof df.policyMode).toBe("string");
      expect(["wood", "fire", "earth", "metal", "water"]).toContain(df.elementInfluence);
      expect(["low", "medium", "high"]).toContain(df.riskLevel);
      expect(Array.isArray(df.requiredActions)).toBe(true);
      expect((df.requiredActions as unknown[]).length).toBeGreaterThan(0);
      expect(Array.isArray(df.forbiddenActions)).toBe(true);
      expect((df.forbiddenActions as unknown[]).length).toBeGreaterThan(0);
      expect(Array.isArray(df.activatedConcepts)).toBe(true);
    }
  });

  test("P0-03: normalizePersonalContext heals legacy Settings enums and plural keys cleanly", () => {
    const legacyPayload = {
      occupation: "Product Lead",
      careerStage: "entry",
      relationshipStatus: "separated",
      healthConcerns: "수면 부족",
      financialGoals: "현금흐름 개선",
      learningGoals: "Rust 학습",
      currentProject: "",
      brandingGoal: "기술 블로그 연재",
    };

    const normalized = normalizePersonalContext(legacyPayload);
    expect(normalized.careerStage).toBe("early");
    expect(normalized.relationshipStatus).toBe("separated");
    expect(normalized.healthConcern).toBe("수면 부족");
    expect(normalized.financialGoal).toBe("현금흐름 개선");
    expect(normalized.learningGoal).toBe("Rust 학습");
    expect(normalized.currentProject).toBeUndefined();

    expect(PersonalContextSchema.safeParse(normalized).success).toBe(true);

    const growthNormalized = normalizePersonalContext({ careerStage: "growth" });
    expect(growthNormalized.careerStage).toBe("mid");

    const reqCheck = DailyForecastRequestSchema.safeParse({
      targetDate: "2026-12-01",
      currentFocus: ["business_finance"],
      personalContext: normalized,
    });
    expect(reqCheck.success).toBe(true);
  });

  test("P0-05: LLM provider resolves gpt-6.1-terra, gemini, and rewrite routing accurately", () => {
    delete process.env.OPENAI_MODEL;
    delete process.env.GOOGLE_MODEL;
    delete process.env.GEMINI_MODEL;
    delete process.env.REWRITE_MODEL;

    expect(DEFAULT_OPENAI_MODEL).toBe("gpt-6.1-terra");
    expect(normalizeProviderKey("gemini")).toBe("google");
    expect(normalizeProviderKey("openai")).toBe("openai");
    expect(resolveDefaultModelForProvider("openai")).toBe("gpt-6.1-terra");
    expect(resolveDefaultModelForProvider("google")).toBe(DEFAULT_GOOGLE_MODEL);

    process.env.GOOGLE_MODEL = "gemini-2.5-pro";
    expect(resolveDefaultModelForProvider("google")).toBe("gemini-2.5-pro");

    process.env.REWRITE_MODEL = "gemini:gemini-2.5-flash";
    expect(resolveProviderAndModel("rewrite", "openai", "gpt-6.1-terra")).toEqual({
      provider: "google",
      model: "gemini-2.5-flash",
    });

    process.env.REWRITE_MODEL = "openai:gpt-6.1-terra";
    expect(resolveProviderAndModel("rewrite", "google", "gemini-2.5-pro")).toEqual({
      provider: "openai",
      model: "gpt-6.1-terra",
    });
  });

  test("P0-04 & P1-01: SQL migrations have unique 4-digit prefixes, idempotent policies, and profiles trigger", () => {
    const migDir = path.join(ROOT_DIR, "supabase", "migrations");
    const files = fs.readdirSync(migDir).filter((f) => f.endsWith(".sql")).sort();

    // Unique numeric version prefixes (no duplicate 0004_)
    const versions = files.map((f) => f.slice(0, 4));
    expect(new Set(versions).size).toBe(versions.length);

    // Ensure expected sequence includes 0001..0013 (without duplicate 0004)
    for (const v of ["0001", "0002", "0003", "0004", "0005", "0006", "0007", "0008", "0009", "0010", "0011", "0012", "0013"]) {
      expect(versions).toContain(v);
    }

    // Track duplicate create policy definitions across migrations unless guarded with drop policy if exists
    const seenPolicies = new Set<string>();
    for (const f of files) {
      const sql = fs.readFileSync(path.join(migDir, f), "utf8");
      const lines = sql.split(/\r?\n/);
      for (let i = 0; i < lines.length; i++) {
        const match = lines[i].match(/^\s*create\s+policy\s+"?([a-zA-Z0-9_]+)"?\s+on\s+([a-zA-Z0-9_.]+)/i);
        if (match) {
          const policyKey = `${match[2]}.${match[1]}`;
          const prevContext = lines.slice(Math.max(0, i - 3), i).join(" ").toLowerCase();
          const hasDropGuard = prevContext.includes(`drop policy if exists`) && prevContext.includes(match[1].toLowerCase());
          if (seenPolicies.has(policyKey)) {
            expect(hasDropGuard).toBe(true);
          }
          seenPolicies.add(policyKey);
        }
      }
    }

    const sql0005 = fs.readFileSync(path.join(migDir, "0005_rlhf_and_vibe_estimation.sql"), "utf8");
    expect(sql0005).toContain("handle_new_user");
    expect(sql0005).toContain("on_auth_user_created");

    const sql0013 = fs.readFileSync(path.join(migDir, "0013_schema_isolation.sql"), "utf8");
    expect(sql0013).toContain("revoke all on schema research from product_ro, anon, authenticated");
  });

  test("FWP00: v3-aem-affect positive and negative contract fixtures pass Zod validation rules", () => {
    const pairs: Array<{ name: string; schema: { safeParse: (v: unknown) => { success: boolean } } }> = [
      { name: "PersonState.json", schema: PersonStateSchema },
      { name: "SensoryPrescriptionV2.json", schema: SensoryPrescriptionV2Schema },
      { name: "PrescriptionEvent.json", schema: PrescriptionEventSchema },
      { name: "EffectObservation.json", schema: EffectObservationSchema },
      { name: "VibeVector.json", schema: VibeVectorV2 },
    ];

    for (const { name, schema } of pairs) {
      const pos = readJsonFixture(`docs/v3-aem-affect/contracts/vf/examples/${name}`);
      const neg = readJsonFixture(`docs/v3-aem-affect/contracts/vf/negative/${name}`);

      const posResult = schema.safeParse(pos);
      expect(posResult.success, `Expected positive fixture ${name} to pass`).toBe(true);

      const negResult = schema.safeParse(neg);
      expect(negResult.success, `Expected negative fixture ${name} to fail`).toBe(false);
    }

    // VibeCheckIn axisSchemaVersion + formVersion check
    const validCheckIn = VibeCheckInSchema.safeParse({
      id: "00000000-0000-0000-0000-000000000010",
      userId: "00000000-0000-0000-0000-000000000011",
      valence: 6,
      arousal: 5,
      energy: 7,
      focus: 6,
      socialLoad: 4,
      axisSchemaVersion: "5.0-candidate-1",
      formVersion: "2.0",
      createdAt: "2026-12-01T00:00:00.000Z",
    });
    expect(validCheckIn.success).toBe(true);

    const invalidCheckIn = VibeCheckInSchema.safeParse({
      id: "00000000-0000-0000-0000-000000000010",
      userId: "00000000-0000-0000-0000-000000000011",
      valence: 6,
      arousal: 5,
      energy: 7,
      focus: 6,
      socialLoad: 4,
      axisSchemaVersion: "invalid-format",
      createdAt: "2026-12-01T00:00:00.000Z",
    });
    expect(invalidCheckIn.success).toBe(false);

    // D-F2 overload non-clinical alias support
    const riskWithOverload = RiskVectorSchema.safeParse({
      id: "00000000-0000-0000-0000-000000000020",
      userId: "00000000-0000-0000-0000-000000000021",
      forecastRequestId: "00000000-0000-0000-0000-000000000022",
      overextension: 0.4,
      scopeLeak: 0.3,
      overclaim: 0.2,
      burnout: 0.6,
      overload: 0.6,
      relationshipDryness: 0.3,
      emotionalOverreaction: 0.2,
      legalSafetyRisk: 0.1,
      missedOpportunity: 0.2,
      primaryRisk: "overload",
      createdAt: "2026-12-01T00:00:00.000Z",
    });
    expect(riskWithOverload.success).toBe(true);
  });

  test("FV-060 / ADR F-02: product source under src/ must never reference research.* schema", () => {
    const srcFiles = collectSourceFiles(path.join(ROOT_DIR, "src"));
    const offenders: string[] = [];

    for (const file of srcFiles) {
      const content = fs.readFileSync(file, "utf8");
      if (/\bresearch\.(effect_observations_raw|hf1_assignments|[a-z0-9_]+)/i.test(content)) {
        offenders.push(path.relative(ROOT_DIR, file));
      }
    }

    expect(offenders).toEqual([]);
  });
});
