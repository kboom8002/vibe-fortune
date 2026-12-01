export interface ForecastTelemetryEvent {
  requestId: string;
  scope: "daily" | "weekly" | "monthly" | "lifetime" | "chat";
  provider: string;
  model?: string;
  fallbackUsed?: boolean;
  totalDurationMs: number;
  nodeDurationsMs?: Record<string, number>;
  safetyFlagCount: number;
  safetyBlocked?: boolean;
  schemaValid?: boolean;
  autoGrade?: string;
  recordedAt?: string;
}

/**
 * Emits structured, PII-free telemetry logs for forecast runtime observability.
 * Never logs raw birth dates, user names, emails, or free-text user messages.
 */
export function recordForecastTelemetry(event: ForecastTelemetryEvent): ForecastTelemetryEvent {
  const payload: ForecastTelemetryEvent = {
    ...event,
    recordedAt: event.recordedAt ?? new Date().toISOString(),
  };

  if (process.env.NODE_ENV !== "test") {
    console.info("[forecast_telemetry]", JSON.stringify(payload));
  }

  return payload;
}
