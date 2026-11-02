import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth-guard";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { friendlyGeminiError, generateCloze } from "@/lib/gemini";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: Request) {
  if (!isSupabaseConfigured) {
    return NextResponse.json({ error: "Supabase not connected." }, { status: 503 });
  }
  const { subtopicId } = (await req.json()) as { subtopicId: string };
  // Content is tutor-vetted: only staff may generate it (students practise what's
  // already in the shared bank/decks, never trigger AI themselves).
  const auth = await requireRole(
    ["admin", "tutor"],
    "Only tutors can generate content."
  );
  if (!auth.ok) return auth.response;
  const { supabase, user } = auth;

  const { data: st } = await supabase
    .from("subtopics")
    .select("id, name, topic_id, learning_outcomes(statement)")
    .eq("id", subtopicId)
    .single();
  if (!st) return NextResponse.json({ error: "Subtopic not found" }, { status: 404 });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const outcomes = ((st as any).learning_outcomes ?? []).map((o: any) => o.statement);

  try {
    const items = await generateCloze(st.name, outcomes, 8);
    if (items.length === 0) {
      return NextResponse.json({ error: "No items generated. Try again." }, { status: 502 });
    }
    const rows = items.map((c) => ({
      subtopic_id: st.id,
      topic_id: st.topic_id,
      text: c.text,
      answer: c.answer,
      created_by: user.id,
    }));
    const { error } = await supabase.from("cloze_items").insert(rows);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ count: rows.length });
  } catch (e) {
    return NextResponse.json({ error: friendlyGeminiError(e) }, { status: 502 });
  }
}
