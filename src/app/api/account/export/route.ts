import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/lib/auth/guard";

const EXPORTABLE_USER_TABLES = [
  "profiles",
  "birth_profiles",
  "manse_charts",
  "major_luck_cycles",
  "vibe_checkins",
  "vibe_history",
  "forecast_requests",
  "context_tensors",
  "concept_states",
  "risk_vectors",
  "action_policies",
  "forecast_outputs",
  "forecast_history",
  "lifetime_fortunes",
  "run_receipts",
  "forecast_feedbacks",
  "safety_events",
  "prescriptions",
  "prescription_events",
  "effect_observations",
] as const;
// NOTE (FV-003 / ADR F-02): person_states (internal dual-timescale coordinates, exportable: false)
// is intentionally excluded from user exports.

export async function GET(request: Request) {
  const auth = await requireAuthenticatedUser(request, {
    scope: "mutation",
    enforceAnonymousTrialLimit: false,
  });
  if (!auth.ok) {
    return auth.response;
  }

  const { user, supabase, isAnonymous } = auth;
  const exportedTables: Record<string, unknown[]> = {};
  const tableErrors: Record<string, string> = {};

  for (const table of EXPORTABLE_USER_TABLES) {
    try {
      const { data, error } = await supabase
        .from(table)
        .select("*")
        .eq("user_id", user.id);

      if (error) {
        tableErrors[table] = error.message;
        exportedTables[table] = [];
      } else {
        exportedTables[table] = data || [];
      }
    } catch (err) {
      tableErrors[table] = err instanceof Error ? err.message : "Query failed";
      exportedTables[table] = [];
    }
  }

  const dateTag = new Date().toISOString().split("T")[0];
  const payload = {
    schemaVersion: "2.0",
    exportedAt: new Date().toISOString(),
    account: {
      userId: user.id,
      email: user.email || null,
      isAnonymous,
    },
    tables: exportedTables,
    ...(Object.keys(tableErrors).length > 0 ? { warnings: tableErrors } : {}),
  };

  return new NextResponse(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="tco_vibe_fortune_coach_data_${dateTag}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
