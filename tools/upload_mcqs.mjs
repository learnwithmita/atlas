#!/usr/bin/env node
/**
 * Import MCQs from a JSON file into generated_questions as type='mcq' rows with
 * an `options` jsonb array. Requires migration 0031 (options column). Deduped
 * by stem. Source='ai', created_by=null (shared/curated).
 *
 * Env: SUPABASE_URL (or NEXT_PUBLIC_SUPABASE_URL) + SUPABASE_SERVICE_ROLE_KEY.
 * Usage: node tools/upload_mcqs.mjs <json-file>
 *
 * JSON: { topicId, subjectId, questions: [{ lo, stem, marks?, options:[{label,text,correct,rationale}] }] }
 */
import { readFileSync } from "node:fs";

const file = process.argv[2];
if (!file) {
  console.error("Usage: node tools/upload_mcqs.mjs <json-file>");
  process.exit(1);
}
const BASE = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_ROLE;
if (!BASE || !KEY) {
  console.error("Missing SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY in env.");
  process.exit(1);
}
const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };

const doc = JSON.parse(readFileSync(file, "utf8"));
const { topicId, subjectId, questions } = doc;
if (!topicId || !subjectId || !Array.isArray(questions)) {
  console.error("JSON needs topicId, subjectId and a questions array.");
  process.exit(1);
}

// Existing stems for this topic (dedupe).
const existRes = await fetch(
  `${BASE}/rest/v1/generated_questions?topic_id=eq.${topicId}&select=stem`,
  { headers: H }
);
const existing = new Set((await existRes.json()).map((r) => (r.stem || "").trim()));

const rows = [];
for (const q of questions) {
  const stem = (q.stem || "").trim();
  if (!stem || existing.has(stem)) continue;
  const opts = q.options || [];
  const correct = opts.filter((o) => o.correct);
  if (opts.length < 2 || correct.length !== 1) {
    console.error(`SKIP (needs exactly one correct option): ${stem.slice(0, 50)}`);
    continue;
  }
  rows.push({
    topic_id: topicId,
    subject_id: subjectId,
    stem,
    marks: q.marks ?? 1,
    type: "mcq",
    command_words: [],
    options: opts,
    model_answer: `${correct[0].label}. ${correct[0].text}`,
    mark_scheme: [],
    source: "ai",
    created_by: null,
  });
}

if (rows.length === 0) {
  console.log("Nothing new to insert (all duplicates or invalid).");
  process.exit(0);
}

const res = await fetch(`${BASE}/rest/v1/generated_questions`, {
  method: "POST",
  headers: { ...H, Prefer: "return=minimal" },
  body: JSON.stringify(rows),
});
if (!res.ok) {
  console.error(`Failed (${res.status}): ${await res.text()}`);
  process.exit(1);
}
console.log(`Inserted ${rows.length} MCQs (skipped ${questions.length - rows.length}).`);
