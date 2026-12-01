import { AsyncLocalStorage } from "node:async_hooks";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const userDbStorage = new AsyncLocalStorage<SupabaseClient<any, any, any>>();

export function isValidUuid(id?: string | null): boolean {
  return UUID_REGEX.test(id || "");
}

/**
 * Bind the caller's RLS-enforced Supabase client (cookie/JWT scoped) to the async execution context.
 * All LangGraph nodes invoking getDbClient() inside fn() automatically inherit auth.uid() RLS enforcement.
 */
export function runWithUserDbClient<T>(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  client: SupabaseClient<any, any, any>,
  fn: () => Promise<T>
): Promise<T> {
  return userDbStorage.run(client, fn);
}

/**
 * Returns the request-scoped user Supabase client when executing inside runWithUserDbClient().
 * Never escalates to SUPABASE_SERVICE_ROLE_KEY.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function getDbClient(): SupabaseClient<any, any, any> {
  const scoped = userDbStorage.getStore();
  if (scoped) {
    return scoped;
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
  return createClient(url, anonKey, {
    auth: {
      persistSession: false,
    },
  });
}

/**
 * Admin Supabase client using SUPABASE_SERVICE_ROLE_KEY.
 * Strictly restricted to privileged system operations (e.g. DELETE /api/account auth.admin.deleteUser
 * and offline batch maintenance jobs). Never use inside user-facing forecast workflows.
 */
export function getAdminDbClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY is required for admin operations");
  }
  return createClient(url, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
