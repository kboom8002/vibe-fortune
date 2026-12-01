export type PlanTier = "anonymous_trial" | "free" | "pro";

export interface PlanEntitlements {
  tier: PlanTier;
  billingEnabled: boolean;
  dailyForecastLimitPerDay: number;
  chatMessagesPerDay: number;
  allowWeeklyMonthly: boolean;
  allowLifetimeReport: boolean;
  allowRecomposition: boolean;
}

export function isBillingEnabled(): boolean {
  return process.env.ENABLE_BILLING === "true";
}

/**
 * Commercial tier entitlements gated behind ENABLE_BILLING (default false during MVP per AGENTS.md §4).
 * When billing is disabled, authenticated non-anonymous users receive full MVP evaluation access,
 * while anonymous trial users remain bounded to the 1-time trial quota enforced in auth/guard.ts.
 */
export function getPlanEntitlements(tier: PlanTier): PlanEntitlements {
  const billingEnabled = isBillingEnabled();

  if (!billingEnabled) {
    if (tier === "anonymous_trial") {
      return {
        tier,
        billingEnabled: false,
        dailyForecastLimitPerDay: 1,
        chatMessagesPerDay: 5,
        allowWeeklyMonthly: false,
        allowLifetimeReport: false,
        allowRecomposition: false,
      };
    }
    return {
      tier,
      billingEnabled: false,
      dailyForecastLimitPerDay: 10,
      chatMessagesPerDay: 60,
      allowWeeklyMonthly: true,
      allowLifetimeReport: true,
      allowRecomposition: true,
    };
  }

  if (tier === "pro") {
    return {
      tier,
      billingEnabled: true,
      dailyForecastLimitPerDay: 50,
      chatMessagesPerDay: 300,
      allowWeeklyMonthly: true,
      allowLifetimeReport: true,
      allowRecomposition: true,
    };
  }

  return {
    tier,
    billingEnabled: true,
    dailyForecastLimitPerDay: tier === "anonymous_trial" ? 1 : 3,
    chatMessagesPerDay: tier === "anonymous_trial" ? 5 : 20,
    allowWeeklyMonthly: false,
    allowLifetimeReport: false,
    allowRecomposition: false,
  };
}
