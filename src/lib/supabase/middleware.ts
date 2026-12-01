import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });
  let verifiedUser: { id: string; is_anonymous?: boolean } | null = null;

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (supabaseUrl && supabaseAnonKey) {
    try {
      const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
        cookies: {
          getAll() {
            return request.cookies.getAll();
          },
          setAll(cookiesToSet) {
            cookiesToSet.forEach(({ name, value }) =>
              request.cookies.set(name, value)
            );
            supabaseResponse = NextResponse.next({ request });
            cookiesToSet.forEach(({ name, value, options }) =>
              supabaseResponse.cookies.set(name, value, options)
            );
          },
        },
      });

      const { data, error } = await supabase.auth.getUser();
      if (!error && data?.user) {
        verifiedUser = data.user;
      }
    } catch {
      // Fail-closed: leave verifiedUser = null
      verifiedUser = null;
    }
  }

  // Require a verified Supabase user (regular or anonymous trial) on all /app/* routes
  if (request.nextUrl.pathname.startsWith("/app") && !verifiedUser) {
    const url = request.nextUrl.clone();
    const targetPath = request.nextUrl.pathname + request.nextUrl.search;
    url.pathname = "/auth/sign-in";
    url.search = "";
    url.searchParams.set("next", targetPath);

    const redirectResponse = NextResponse.redirect(url);
    // Clear any legacy spoofed guest cookie if present
    if (request.cookies.has("sb-guest-auth-token")) {
      redirectResponse.cookies.set("sb-guest-auth-token", "", { path: "/", maxAge: 0 });
    }
    return redirectResponse;
  }

  return supabaseResponse;
}
