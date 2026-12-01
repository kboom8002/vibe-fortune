import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/lib/auth/guard";
import { normalizePersonalContext } from "@/schemas/personal-context.schema";
import {
  PersonalContextUpdateRequestSchema,
  PersonalContextUpdateResponseSchema,
} from "@/schemas/api-contracts.schema";

export async function GET(request: Request) {
  const auth = await requireAuthenticatedUser(request, {
    scope: "mutation",
    enforceAnonymousTrialLimit: false,
  });
  if (!auth.ok) {
    return auth.response;
  }

  const { user, supabase } = auth;
  const { data, error } = await supabase
    .from("profiles")
    .select("personal_context, updated_at")
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) {
    return NextResponse.json(
      { error: "개인 맥락 정보를 조회하지 못했습니다.", detail: error.message },
      { status: 500 }
    );
  }

  return NextResponse.json({
    personalContext: normalizePersonalContext(data?.personal_context || {}),
    updatedAt: data?.updated_at || null,
  });
}

export async function PUT(request: Request) {
  const auth = await requireAuthenticatedUser(request, {
    scope: "mutation",
    enforceAnonymousTrialLimit: false,
  });
  if (!auth.ok) {
    return auth.response;
  }

  const { user, supabase } = auth;

  try {
    const body = await request.json();
    const normalized = normalizePersonalContext(body);
    const parsed = PersonalContextUpdateRequestSchema.safeParse(normalized);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "개인 맥락 입력 형식이 올바르지 않습니다.", details: parsed.error.issues },
        { status: 400 }
      );
    }

    const updatedAt = new Date().toISOString();
    const { error: upsertError } = await supabase
      .from("profiles")
      .upsert(
        {
          user_id: user.id,
          personal_context: parsed.data,
          updated_at: updatedAt,
        },
        { onConflict: "user_id" }
      );

    if (upsertError) {
      return NextResponse.json(
        { error: "개인 맥락 서버 저장에 실패했습니다.", detail: upsertError.message },
        { status: 500 }
      );
    }

    const response = {
      success: true,
      personalContext: parsed.data,
      updatedAt,
    };

    PersonalContextUpdateResponseSchema.parse(response);
    return NextResponse.json(response);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid JSON payload";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
