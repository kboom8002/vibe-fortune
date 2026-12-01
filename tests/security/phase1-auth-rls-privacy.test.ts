import { describe, test, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";

const mockGetUser = vi.fn();
const mockSignOut = vi.fn(async () => ({ error: null }));
const mockDeleteUser = vi.fn(async () => ({ data: { user: null }, error: null }));
const mockFromSelectCount = vi.fn(async () => ({ count: 0, error: null }));
const queriedTables: string[] = [];

vi.mock("@supabase/ssr", () => ({
  createServerClient: vi.fn(() => ({
    auth: {
      getUser: mockGetUser,
    },
  })),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    auth: {
      getUser: mockGetUser,
      signOut: mockSignOut,
    },
    from: vi.fn((table: string) => {
      queriedTables.push(table);
      return {
        select: vi.fn((_cols?: string, opts?: { count?: string; head?: boolean }) => ({
          eq: vi.fn(() => {
            if (opts?.head) {
              return mockFromSelectCount();
            }
            return Promise.resolve({ data: [], error: null });
          }),
        })),
      };
    }),
  })),
}));

vi.mock("@supabase/supabase-js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@supabase/supabase-js")>();
  return {
    ...actual,
    createClient: vi.fn((url: string, key: string) => {
      if (key === "test-service-role-key") {
        return {
          _key: key,
          _url: url,
          auth: {
            admin: {
              deleteUser: mockDeleteUser,
            },
          },
        };
      }
      return {
        _key: key,
        _url: url,
        auth: {},
      };
    }),
  };
});

describe("Wave 2 (Phase 1): Auth, Proxy, 1-Time Anonymous Trial, User-Scoped RLS & Privacy", () => {
  const envSnapshot = { ...process.env };

  beforeEach(async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "test-anon-key";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role-key";

    mockGetUser.mockReset();
    mockSignOut.mockClear();
    mockDeleteUser.mockClear();
    mockFromSelectCount.mockReset().mockResolvedValue({ count: 0, error: null });
    queriedTables.length = 0;

    const { resetRateLimitStore, resetAnonymousTrialStore } = await import("@/lib/auth/guard");
    resetRateLimitStore();
    resetAnonymousTrialStore();
  });

  afterEach(() => {
    process.env = { ...envSnapshot };
  });

  test("P0-06: updateSession blocks forged sb-guest-auth-token cookie and clears it", async () => {
    mockGetUser.mockResolvedValueOnce({ data: { user: null }, error: { message: "Invalid JWT" } });
    const { updateSession } = await import("@/lib/supabase/middleware");

    const req = new NextRequest("http://localhost:3000/app/daily?tab=domains", {
      headers: {
        cookie: "sb-guest-auth-token=demo",
      },
    });

    const res = await updateSession(req);
    expect(res.status).toBe(307);
    const location = res.headers.get("location") || "";
    expect(location).toContain("/auth/sign-in?next=%2Fapp%2Fdaily%3Ftab%3Ddomains");
    expect(res.cookies.get("sb-guest-auth-token")?.value).toBe("");
  });

  test("1-time trial: updateSession allows verified Supabase anonymous user on /app/*", async () => {
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: "11111111-1111-4111-8111-111111111111", is_anonymous: true } },
      error: null,
    });
    const { updateSession } = await import("@/lib/supabase/middleware");

    const req = new NextRequest("http://localhost:3000/app/daily");
    const res = await updateSession(req);
    expect(res.status).toBe(200);
    expect(res.headers.get("location")).toBeNull();
  });

  test("P0-07: requireAuthenticatedUser rejects unauthenticated calls, enforces 1-time anonymous cap, and rate-limits heavy bursts", async () => {
    const { requireAuthenticatedUser } = await import("@/lib/auth/guard");
    const dummyReq = new Request("http://localhost:3000/api/forecast/daily", { method: "POST" });

    // 1. Unauthenticated -> 401
    mockGetUser.mockResolvedValueOnce({ data: { user: null }, error: null });
    const unauth = await requireAuthenticatedUser(dummyReq, {
      scope: "forecast_daily",
      enforceAnonymousTrialLimit: true,
    });
    expect(unauth.ok).toBe(false);
    if (!unauth.ok) {
      expect(unauth.response.status).toBe(401);
    }

    // 2. Anonymous user first call -> ok, second call -> 403 TRIAL_LIMIT_REACHED
    const anonUser = { id: "22222222-2222-4222-8222-222222222222", is_anonymous: true };
    mockGetUser.mockResolvedValue({ data: { user: anonUser }, error: null });

    const firstTrial = await requireAuthenticatedUser(dummyReq, {
      scope: "forecast_daily",
      enforceAnonymousTrialLimit: true,
    });
    expect(firstTrial.ok).toBe(true);
    if (firstTrial.ok) {
      firstTrial.markAnonymousTrialUsed();
    }

    const secondTrial = await requireAuthenticatedUser(dummyReq, {
      scope: "forecast_daily",
      enforceAnonymousTrialLimit: true,
    });
    expect(secondTrial.ok).toBe(false);
    if (!secondTrial.ok) {
      expect(secondTrial.response.status).toBe(403);
      const body = await secondTrial.response.json();
      expect(body.code).toBe("TRIAL_LIMIT_REACHED");
      expect(body.upgradeUrl).toBe("/auth/sign-up?upgrade=1");
    }

    // 3. Regular user rate limited after 5 forecast_daily calls/min -> 429
    const regularUser = { id: "33333333-3333-4333-8333-333333333333", is_anonymous: false };
    mockGetUser.mockResolvedValue({ data: { user: regularUser }, error: null });
    for (let i = 0; i < 5; i++) {
      const okRes = await requireAuthenticatedUser(dummyReq, { scope: "forecast_daily" });
      expect(okRes.ok).toBe(true);
    }
    const limitedRes = await requireAuthenticatedUser(dummyReq, { scope: "forecast_daily" });
    expect(limitedRes.ok).toBe(false);
    if (!limitedRes.ok) {
      expect(limitedRes.response.status).toBe(429);
      expect(limitedRes.response.headers.get("Retry-After")).toBeTruthy();
    }
  });

  test("P0-08: getDbClient returns scoped client under runWithUserDbClient and never escalates to service role key", async () => {
    const { getDbClient, runWithUserDbClient } = await import("@/lib/supabase/db");

    const fallbackClient = getDbClient() as unknown as { _key?: string };
    expect(fallbackClient._key).toBe("test-anon-key");
    expect(fallbackClient._key).not.toBe("test-service-role-key");

    const sentinelScopedClient = { _scoped: true } as unknown as Parameters<typeof runWithUserDbClient>[0];
    const inside = await runWithUserDbClient(sentinelScopedClient, async () => {
      return getDbClient();
    });
    expect(inside).toBe(sentinelScopedClient);
  });

  test("P0-09 & FV-003: GET /api/account/export requires auth and excludes person_states", async () => {
    const { GET } = await import("@/app/api/account/export/route");
    const req = new Request("http://localhost:3000/api/account/export", { method: "GET" });

    // Unauthenticated -> 401
    mockGetUser.mockResolvedValueOnce({ data: { user: null }, error: null });
    const unauthRes = await GET(req);
    expect(unauthRes.status).toBe(401);

    // Authenticated -> JSON export excluding person_states
    mockGetUser.mockResolvedValueOnce({
      data: {
        user: {
          id: "44444444-4444-4444-8444-444444444444",
          email: "user@example.com",
          is_anonymous: false,
        },
      },
      error: null,
    });
    const okRes = await GET(req);
    expect(okRes.status).toBe(200);
    expect(okRes.headers.get("Content-Disposition")).toContain("tco_vibe_fortune_coach_data_");

    const exported = await okRes.json();
    expect(exported.account.userId).toBe("44444444-4444-4444-8444-444444444444");
    expect(queriedTables).not.toContain("person_states");
    expect(exported.tables.person_states).toBeUndefined();
  });

  test("P0-09: DELETE /api/account requires auth and permanently deletes user via Supabase admin", async () => {
    const { DELETE } = await import("@/app/api/account/route");
    const req = new Request("http://localhost:3000/api/account", { method: "DELETE" });

    // Unauthenticated -> 401
    mockGetUser.mockResolvedValueOnce({ data: { user: null }, error: null });
    const unauthRes = await DELETE(req);
    expect(unauthRes.status).toBe(401);
    expect(mockDeleteUser).not.toHaveBeenCalled();

    // Authenticated -> admin.deleteUser + signOut
    const uid = "55555555-5555-4555-8555-555555555555";
    mockGetUser.mockResolvedValueOnce({
      data: { user: { id: uid, is_anonymous: false } },
      error: null,
    });
    const okRes = await DELETE(req);
    expect(okRes.status).toBe(200);
    expect(mockDeleteUser).toHaveBeenCalledWith(uid);
    expect(mockSignOut).toHaveBeenCalledTimes(1);

    const body = await okRes.json();
    expect(body.status).toBe("deleted");
    expect(body.userId).toBe(uid);
  });
});
