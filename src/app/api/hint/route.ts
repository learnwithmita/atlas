import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getEntitlement } from "@/lib/entitlements";
import { rateLimit } from "@/lib/ratelimit";

export const runtime = "nodejs";

// Daily hint allowance by tier. Hints are a nudge, not the answer, so they are
// gated: free students get a few a day, paid tiers more. (While billing is off,
// everyone resolves to premium.)
const HINTS_PER_DAY: Record<string, number> = { free: 3, pro: 8, premium: 30 };

/**
 * Reveal the one stored approach-hint for an open-ended bank question, counted
 * against the student's daily allowance. The hint text never ships with the
 * question — it is fetched here so the limit is enforced server-side.
 */
export async function POST(req: Request) {
  const { bankId } = (await req.json().catch(() => ({}))) as { bankId?: string };
  if (!bankId) return NextResponse.json({ error: "No question." }, { status: 400 });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });

  const ent = await getEntitlement();
  const perDay = HINTS_PER_DAY[ent.tier] ?? 3;
  if (!(await rateLimit(`hint:${user.id}`, perDay, 86400))) {
    return NextResponse.json(
      {
        error: `You've used today's ${perDay} hints. They reset tomorrow${
          ent.tier === "free" ? " — or upgrade for more." : "."
        }`,
        upgrade: ent.tier === "free",
      },
      { status: 402 }
    );
  }

  const { data } = await supabase
    .from("generated_questions")
    .select("hint")
    .eq("id", bankId)
    .single();
  const hint = data?.hint ?? null;
  if (!hint) return NextResponse.json({ error: "No hint for this question." }, { status: 404 });
  return NextResponse.json({ hint });
}
