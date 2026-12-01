import { NextResponse } from "next/server";
import { requireAuthenticatedUser } from "@/lib/auth/guard";
import { getAdminDbClient } from "@/lib/supabase/db";

export async function DELETE(request: Request) {
  const auth = await requireAuthenticatedUser(request, {
    scope: "mutation",
    enforceAnonymousTrialLimit: false,
  });
  if (!auth.ok) {
    return auth.response;
  }

  const { user, supabase } = auth;

  try {
    const adminClient = getAdminDbClient();
    const { error: deleteError } = await adminClient.auth.admin.deleteUser(user.id);

    if (deleteError) {
      return NextResponse.json(
        {
          error: "계정 및 서버 데이터 영구 삭제에 실패했습니다.",
          detail: deleteError.message,
        },
        { status: 500 }
      );
    }

    await supabase.auth.signOut().catch(() => {});

    const response = NextResponse.json({
      status: "deleted",
      userId: user.id,
      deletedAt: new Date().toISOString(),
    });
    response.cookies.set("sb-guest-auth-token", "", { path: "/", maxAge: 0 });
    response.cookies.set("vibe-auth-flag", "", { path: "/", maxAge: 0 });
    return response;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown account deletion error";
    return NextResponse.json(
      {
        error: "계정 및 서버 데이터 영구 삭제 처리 중 오류가 발생했습니다.",
        detail: message,
      },
      { status: 500 }
    );
  }
}
