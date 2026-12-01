import { NextResponse } from "next/server";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

export type RateLimitScope =
  | "forecast_daily"
  | "forecast_weekly"
  | "forecast_monthly"
  | "forecast_lifetime"
  | "forecast_stream"
  | "forecast_chat"
  | "mutation";

const RATE_LIMIT_WINDOW_MS = 60_000;

const RATE_LIMITS_PER_MINUTE: Record<RateLimitScope, number> = {
  forecast_daily: 5,
  forecast_weekly: 5,
  forecast_monthly: 5,
  forecast_lifetime: 3,
  forecast_stream: 5,
  forecast_chat: 15,
  mutation: 30,
};

const rateLimitStore = new Map<string, number[]>();
const anonymousTrialUsedUsers = new Set<string>();

export function resetRateLimitStore(): void {
  rateLimitStore.clear();
}

export function resetAnonymousTrialStore(): void {
  anonymousTrialUsedUsers.clear();
}

function checkRateLimit(userId: string, scope: RateLimitScope): { allowed: boolean; retryAfterSec: number } {
  const maxRequests = RATE_LIMITS_PER_MINUTE[scope];
  const key = `${userId}:${scope}`;
  const now = Date.now();
  const windowStart = now - RATE_LIMIT_WINDOW_MS;

  const recent = (rateLimitStore.get(key) || []).filter((ts) => ts > windowStart);
  if (recent.length >= maxRequests) {
    const oldestInWindow = recent[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldestInWindow + RATE_LIMIT_WINDOW_MS - now) / 1000));
    rateLimitStore.set(key, recent);
    return { allowed: false, retryAfterSec };
  }

  recent.push(now);
  rateLimitStore.set(key, recent);
  return { allowed: true, retryAfterSec: 0 };
}

export type AuthGuardResult =
  | {
      ok: true;
      user: User;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      supabase: SupabaseClient<any, any, any>;
      isAnonymous: boolean;
      markAnonymousTrialUsed: () => void;
    }
  | {
      ok: false;
      response: NextResponse;
    };

/**
 * Authenticates the caller using Supabase server session cookies, enforces per-user sliding-window
 * rate limits, and enforces the 1-time free trial cap for Supabase anonymous sessions (`is_anonymous`).
 */
export async function requireAuthenticatedUser(
  _request: Request,
  options: { scope: RateLimitScope; enforceAnonymousTrialLimit?: boolean }
): Promise<AuthGuardResult> {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();

    if (error || !user) {
      return {
        ok: false,
        response: NextResponse.json(
          {
            status: "unauthorized",
            code: "AUTH_REQUIRED",
            error: "로그인이 필요합니다. 먼저 로그인하거나 1회 무료 체험을 시작해 주세요.",
          },
          { status: 401 }
        ),
      };
    }

    const rateCheck = checkRateLimit(user.id, options.scope);
    if (!rateCheck.allowed) {
      return {
        ok: false,
        response: NextResponse.json(
          {
            status: "rate_limited",
            code: "RATE_LIMITED",
            error: "요청 한도를 초과했습니다. 잠시 후 다시 시도해 주세요.",
          },
          {
            status: 429,
            headers: {
              "Retry-After": String(rateCheck.retryAfterSec),
            },
          }
        ),
      };
    }

    const isAnonymous = Boolean((user as User & { is_anonymous?: boolean }).is_anonymous);

    if (options.enforceAnonymousTrialLimit && isAnonymous) {
      let existingCount = 0;
      try {
        const countRes = await supabase
          .from("forecast_outputs")
          .select("id", { count: "exact", head: true })
          .eq("user_id", user.id);
        existingCount = countRes?.count ?? 0;
      } catch {
        existingCount = 0;
      }

      if (existingCount >= 1 || anonymousTrialUsedUsers.has(user.id)) {
        return {
          ok: false,
          response: NextResponse.json(
            {
              status: "upgrade_required",
              code: "TRIAL_LIMIT_REACHED",
              error: "무료 1회 체험이 완료되었습니다. 회원가입으로 기존 기록을 그대로 승계하고 계속 이용하세요.",
              upgradeUrl: "/auth/sign-up?upgrade=1",
            },
            { status: 403 }
          ),
        };
      }
    }

    return {
      ok: true,
      user,
      supabase,
      isAnonymous,
      markAnonymousTrialUsed: () => {
        if (isAnonymous) {
          anonymousTrialUsedUsers.add(user.id);
        }
      },
    };
  } catch (err) {
    console.error("[AuthGuard] Failed to verify authenticated user:", err);
    return {
      ok: false,
      response: NextResponse.json(
        {
          status: "unauthorized",
          code: "AUTH_REQUIRED",
          error: "인증 세션 확인 중 오류가 발생했습니다.",
        },
        { status: 401 }
      ),
    };
  }
}
