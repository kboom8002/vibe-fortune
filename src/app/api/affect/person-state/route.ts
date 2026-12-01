import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuthenticatedUser } from "@/lib/auth/guard";
import {
  AXIS_SCHEMA_VERSION,
  checkInTo12AxisObservation,
  createConstantAxisVector,
  createZeroAxisVector,
  importVbtiBaseline,
  revokeVbtiBaseline,
  stepDualTimescaleKalman,
  type AxisVector,
  type DualTimescaleState,
  VIBE_12_AXES,
} from "@/lib/affect/kalman-person-state";
import type { Json } from "@/types/database.types";

const AxisPartialSchema = z.record(z.string(), z.number().min(-1).max(1));

const PersonStatePostSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("step_checkin"),
    checkIn: z.object({
      valence: z.number().min(0).max(10),
      arousal: z.number().min(0).max(10),
      energy: z.number().min(0).max(10),
      focus: z.number().min(0).max(10),
      socialLoad: z.number().min(0).max(10),
      sleepHours: z.number().min(0).max(24).optional(),
    }),
  }),
  z.object({
    action: z.literal("import_vbti"),
    consentScopes: z.array(z.string()),
    baselineVector: AxisPartialSchema,
    residualSigma: z.record(z.string(), z.number().min(0).max(1)).optional(),
    crosswalkVersion: z.string().optional(),
  }),
]);

function rowToAxisVector(raw: Json | null | undefined, fallbackValue: number): AxisVector {
  const out = createConstantAxisVector(fallbackValue);
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    const obj = raw as Record<string, unknown>;
    for (const ax of VIBE_12_AXES) {
      if (typeof obj[ax] === "number" && Number.isFinite(obj[ax] as number)) {
        out[ax] = obj[ax] as number;
      }
    }
  }
  return out;
}

export async function GET(req: Request) {
  const guard = await requireAuthenticatedUser(req, { scope: "mutation" });
  if (!guard.ok) return guard.response;

  const { user, supabase } = guard;
  const { data, error } = await supabase
    .from("person_states")
    .select("*")
    .eq("user_id", user.id)
    .order("estimated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    return NextResponse.json(
      { error: "PERSON_STATE_READ_FAILED", message: error.message },
      { status: 500 }
    );
  }

  if (!data) {
    const zero = createZeroAxisVector();
    return NextResponse.json(
      {
        exportable: false,
        personState: null,
        defaultBaseline: {
          vBar: zero,
          deltaV: zero,
          sigmaDiag: createConstantAxisVector(1.0),
          axisSchemaVersion: AXIS_SCHEMA_VERSION,
        },
      },
      { status: 200 }
    );
  }

  const vBar = rowToAxisVector(data.v_bar, 0);
  const deltaV = rowToAxisVector(data.delta_v, 0);
  const vHat = createZeroAxisVector();
  for (const ax of VIBE_12_AXES) {
    vHat[ax] = Math.max(-1, Math.min(1, Number((vBar[ax] + deltaV[ax]).toFixed(4))));
  }

  return NextResponse.json(
    {
      exportable: false,
      personState: {
        id: data.id,
        userRef: user.id,
        vBar,
        deltaV,
        vHat,
        sigmaDiag: rowToAxisVector(data.sigma_diag, 0.5),
        axisSchemaVersion: data.axis_schema_version,
        crosswalkVersion: data.crosswalk_version,
        baselineSource: data.baseline_source ?? "none",
        estimatedAt: data.estimated_at,
        exportable: false,
      },
    },
    { status: 200 }
  );
}

export async function POST(req: Request) {
  const guard = await requireAuthenticatedUser(req, { scope: "mutation" });
  if (!guard.ok) return guard.response;

  try {
    const body = await req.json();
    const parsed = PersonStatePostSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "INVALID_INPUT", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { user, supabase } = guard;
    let nextState: DualTimescaleState;

    if (parsed.data.action === "import_vbti") {
      if (!parsed.data.consentScopes.includes("baseline:import")) {
        return NextResponse.json(
          { error: "CONSENT_SCOPE_REQUIRED", message: "'baseline:import' scope is required." },
          { status: 403 }
        );
      }
      nextState = importVbtiBaseline({
        userRef: user.id,
        consentScopes: parsed.data.consentScopes,
        baselineVector: parsed.data.baselineVector as Partial<AxisVector>,
        residualSigma: parsed.data.residualSigma as Partial<AxisVector> | undefined,
        crosswalkVersion: parsed.data.crosswalkVersion,
      });
    } else {
      const { data: prevRow } = await supabase
        .from("person_states")
        .select("*")
        .eq("user_id", user.id)
        .order("estimated_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      const prevState = prevRow
        ? {
            vBar: rowToAxisVector(prevRow.v_bar, 0),
            deltaV: rowToAxisVector(prevRow.delta_v, 0),
            sigmaDiag: rowToAxisVector(prevRow.sigma_diag, 0.6),
            baselineSource: (prevRow.baseline_source as "vbti_import" | "population" | "none") || "population",
          }
        : undefined;

      // Ensure 12-axis observation crosswalk runs deterministically
      checkInTo12AxisObservation(parsed.data.checkIn);
      nextState = stepDualTimescaleKalman({
        userRef: user.id,
        prevState,
        checkIn: parsed.data.checkIn,
      });
    }

    const { error: insertErr } = await supabase.from("person_states").insert({
      user_id: user.id,
      axis_schema_version: nextState.axisSchemaVersion,
      crosswalk_version: nextState.crosswalkVersion,
      baseline_source: nextState.baselineSource,
      v_bar: nextState.vBar as unknown as Json,
      delta_v: nextState.deltaV as unknown as Json,
      sigma_diag: nextState.sigmaDiag as unknown as Json,
      estimated_at: nextState.estimatedAt,
    });

    if (insertErr) {
      return NextResponse.json(
        { error: "PERSON_STATE_SAVE_FAILED", message: insertErr.message },
        { status: 500 }
      );
    }

    return NextResponse.json({ exportable: false, personState: nextState }, { status: 200 });
  } catch (err) {
    return NextResponse.json(
      {
        error: "PERSON_STATE_ERROR",
        message: err instanceof Error ? err.message : "Failed to update person state",
      },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  const guard = await requireAuthenticatedUser(req, { scope: "mutation" });
  if (!guard.ok) return guard.response;

  const { user, supabase } = guard;
  const resetState = revokeVbtiBaseline(user.id);

  const { error } = await supabase.from("person_states").insert({
    user_id: user.id,
    axis_schema_version: resetState.axisSchemaVersion,
    crosswalk_version: null,
    baseline_source: "none",
    v_bar: resetState.vBar as unknown as Json,
    delta_v: resetState.deltaV as unknown as Json,
    sigma_diag: resetState.sigmaDiag as unknown as Json,
    estimated_at: resetState.estimatedAt,
  });

  if (error) {
    return NextResponse.json(
      { error: "BASELINE_REVOKE_FAILED", message: error.message },
      { status: 500 }
    );
  }

  return NextResponse.json({ revoked: true, exportable: false, personState: resetState }, { status: 200 });
}
