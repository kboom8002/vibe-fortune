import { describe, test, expect, vi, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";

const recordedUpserts: Array<{ table: string; payload: Record<string, unknown> }> = [];
const existingTables = new Set<string>();

vi.mock("../../src/lib/supabase/db", () => ({
  getDbClient: () => ({
    from: (table: string) => ({
      select: () => {
        let eqId = "";
        const chain = {
          eq: (col: string, val: string) => {
            if (col === "id") eqId = val;
            return chain;
          },
          maybeSingle: async () => ({
            data: existingTables.has(`${table}:${eqId}`) ? { id: eqId } : null,
            error: null,
          }),
        };
        return chain;
      },
      upsert: async (payload: Record<string, unknown>) => {
        recordedUpserts.push({ table, payload });
        return { error: null };
      },
      insert: async () => ({ error: null }),
    }),
  }),
  runWithUserDbClient: async (_c: unknown, fn: () => Promise<unknown>) => fn(),
}));

import {
  ForecastWriterLLMOutputSchema,
  ConceptCanonLLMOutputSchema,
  PersistenceNode,
} from "../../src/lib/agent/graph";
import { RewrittenForecastSchema } from "../../src/lib/agent/vibe-rewriter";
import type { VibeFortuneAgentState } from "../../src/lib/agent/state";

/**
 * Recursively asserts that every object node in a JSON schema marks ALL of its
 * properties as required and avoids OpenAI strict-mode-rejected JSON Schema constraints.
 */
function assertOpenAIStrictCompatible(node: unknown, pointer = "$"): void {
  if (!node || typeof node !== "object") return;
  const obj = node as Record<string, unknown>;

  if (obj.type === "object" && obj.properties && typeof obj.properties === "object") {
    const propKeys = Object.keys(obj.properties as Record<string, unknown>);
    const required = Array.isArray(obj.required) ? obj.required : [];
    for (const key of propKeys) {
      expect(
        required.includes(key),
        `${pointer}: property "${key}" must be in required[] for OpenAI strict JSON Schema`
      ).toBe(true);
      assertOpenAIStrictCompatible((obj.properties as Record<string, unknown>)[key], `${pointer}.${key}`);
    }
  }

  if (obj.items) {
    assertOpenAIStrictCompatible(obj.items, `${pointer}[]`);
  }
  if (Array.isArray(obj.anyOf)) {
    for (let i = 0; i < obj.anyOf.length; i++) {
      assertOpenAIStrictCompatible(obj.anyOf[i], `${pointer}.anyOf[${i}]`);
    }
  }
}

describe("Production Audit Regressions (P0-1 ~ P1-3)", () => {
  beforeEach(() => {
    recordedUpserts.length = 0;
    existingTables.clear();
  });

  test("P0-2: All OpenAI structured-output Zod schemas are Strict JSON Schema compatible", () => {
    for (const [name, schema] of [
      ["ForecastWriterLLMOutputSchema", ForecastWriterLLMOutputSchema],
      ["ConceptCanonLLMOutputSchema", ConceptCanonLLMOutputSchema],
      ["RewrittenForecastSchema", RewrittenForecastSchema],
    ] as const) {
      const jsonSchema = z.toJSONSchema(schema);
      assertOpenAIStrictCompatible(jsonSchema, name);
    }
  });

  test("P0-3: PersistenceNode clears unsaved FK references before upserting forecast_requests and forecast_outputs", async () => {
    const userId = "5415b591-caa8-4d09-bd6b-d75a09a6dc9f";
    const savedBirthId = "c5e4ea5a-fd39-4c53-b2c2-48c0862b54bf";
    const unsavedVibeId = "11111111-2222-4333-8444-555555555555";
    existingTables.add(`birth_profiles:${savedBirthId}`);

    const state = {
      userId,
      requestId: "22222222-3333-4444-8555-666666666666",
      input: {
        forecastScope: "daily",
        targetDate: "2026-12-04",
        currentFocus: "business_finance",
        timezone: "Asia/Seoul",
      },
      birthProfile: {
        id: savedBirthId,
        userId,
        name: "테스터",
        birthDateTime: "1990-05-01T14:30:00+09:00",
        timezone: "Asia/Seoul",
        gender: "male",
      },
      vibeCheckIn: {
        id: unsavedVibeId,
        userId,
        valence: 7,
        arousal: 4,
        energy: 7,
        focus: 7,
        socialLoad: 4,
        createdAt: new Date().toISOString(),
      },
      finalOutput: {
        id: "33333333-4444-4555-8666-777777777777",
        userId,
        forecastRequestId: "22222222-3333-4444-8555-666666666666",
        mode: "daily",
        outputJson: { summary: "요약" },
        outputMarkdown: "마크다운",
        grade: "A",
        safetyFlags: [],
        createdAt: new Date().toISOString(),
      },
      runtime: {
        provider: "openai",
        startedAt: new Date().toISOString(),
        nodeHistory: [],
        retryCount: 0,
      },
    } as unknown as VibeFortuneAgentState;

    await PersistenceNode(state);

    const reqUpsert = recordedUpserts.find((u) => u.table === "forecast_requests");
    expect(reqUpsert).toBeDefined();
    expect(reqUpsert?.payload.birth_profile_id).toBe(savedBirthId);
    expect(reqUpsert?.payload.vibe_checkin_id).toBeNull();

    const outUpsert = recordedUpserts.find((u) => u.table === "forecast_outputs");
    expect(outUpsert).toBeDefined();
    expect(outUpsert?.payload.forecast_request_id).toBe("22222222-3333-4444-8555-666666666666");
  });

  test("P1-3: Forecast and chat API routes export maxDuration = 60", () => {
    const routes = [
      "src/app/api/forecast/daily/route.ts",
      "src/app/api/forecast/daily/stream/route.ts",
      "src/app/api/forecast/weekly/route.ts",
      "src/app/api/forecast/monthly/route.ts",
      "src/app/api/forecast/lifetime/route.ts",
      "src/app/api/forecast/chat/route.ts",
    ];
    for (const rel of routes) {
      const content = fs.readFileSync(path.join(process.cwd(), rel), "utf8");
      expect(content, `${rel} should export maxDuration = 60`).toMatch(/export const maxDuration\s*=\s*60/);
    }
  });

  test("P0-1: Navbar disables Next.js prefetching on protected /app links", () => {
    const navbarSrc = fs.readFileSync(path.join(process.cwd(), "src/components/layout/Navbar.tsx"), "utf8");
    const matches = navbarSrc.match(/prefetch=\{false\}/g) || [];
    expect(matches.length).toBeGreaterThanOrEqual(5);
  });
});
