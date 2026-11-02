import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export type AppRole = "admin" | "tutor" | "student";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

/**
 * The resolved caller once the guard has run. `supabase` is the request-scoped
 * server client (reuse it so we don't open a second one), `user` is the signed-in
 * auth user, and `role` is their profile role (null if the profile row is missing).
 */
type Authed = {
  ok: true;
  supabase: SupabaseServerClient;
  user: NonNullable<Awaited<ReturnType<SupabaseServerClient["auth"]["getUser"]>>["data"]["user"]>;
  role: AppRole | null;
};

type Rejected = { ok: false; response: NextResponse };

/**
 * Single source of truth for API-route authorization. Creates the server client,
 * loads the signed-in user and their role, and — when `roles` is given — rejects
 * anyone outside that set with a 403. Pass no `roles` to simply require a signed-in
 * user and read their role (for routes that branch on role rather than block).
 *
 * Usage:
 *   const auth = await requireRole(["admin", "tutor"]);
 *   if (!auth.ok) return auth.response;
 *   const { supabase, user } = auth;
 */
export async function requireRole(
  roles?: AppRole[],
  forbiddenMessage?: string
): Promise<Authed | Rejected> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Not signed in" }, { status: 401 }),
    };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();
  const role = (profile?.role ?? null) as AppRole | null;

  if (roles && !(role && roles.includes(role))) {
    const message =
      forbiddenMessage ??
      (roles.includes("tutor") ? "Admins or tutors only." : "Admins only.");
    return {
      ok: false,
      response: NextResponse.json({ error: message }, { status: 403 }),
    };
  }

  return { ok: true, supabase, user, role };
}
