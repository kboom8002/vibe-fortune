import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/lib/auth/guard";
import { PrescriptionEventSchema } from "@/schemas/sensory-prescription-v2.schema";
import type { Json } from "@/types/database.types";

/**
 * Confirmation Gate (FWP02 / FV-023):
 * Records `shown` | `confirm` | `decline` events to `prescription_events`.
 * - `confirm`: records bounded preference signal (never mutates `person_states`)
 * - `decline`: records cooldown marker (7 days) without mutating preference or state
 * - No response: leaves preference and state completely unchanged
 */
export async function POST(req: Request) {
  const guard = await requireAuthenticatedUser(req, { scope: "mutation" });
  if (!guard.ok) return guard.response;

  try {
    const body = await req.json();
    const parsed = PrescriptionEventSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "INVALID_PRESCRIPTION_EVENT", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const evt = parsed.data;
    const { user, supabase } = guard;

    const { data, error } = await supabase
      .from("prescription_events")
      .insert({
        user_id: user.id,
        prescription_id: evt.prescriptionRef,
        stimulus_ref: evt.stimulusRef,
        event_type: evt.eventType,
        preference_delta:
          evt.eventType === "confirm" && evt.preferenceDelta
            ? (evt.preferenceDelta as unknown as Json)
            : null,
        occurred_at: evt.occurredAt,
      })
      .select("id, event_type, occurred_at")
      .single();

    if (error) {
      return NextResponse.json(
        { error: "PRESCRIPTION_EVENT_SAVE_FAILED", message: error.message },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        recorded: true,
        eventId: data?.id,
        eventType: evt.eventType,
        personStateMutated: false,
      },
      { status: 200 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error: "PRESCRIPTION_EVENT_ERROR",
        message: err instanceof Error ? err.message : "Failed to record event",
      },
      { status: 500 }
    );
  }
}
