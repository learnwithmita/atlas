#!/usr/bin/env node
/**
 * Dump the curriculum tree (subjects → topics → subtopics → learning outcomes)
 * from Supabase into a JSON reference file, so content generation can use the
 * REAL topic/subtopic ids and learning-outcome codes instead of guessing them.
 *
 * Read-only: it never writes to the database.
 *
 * Env: SUPABASE_URL (or NEXT_PUBLIC_SUPABASE_URL) + SUPABASE_SERVICE_ROLE_KEY.
 * Usage:
 *   node tools/dump_curriculum.mjs [subjectNameFilter] [outFile]
 * Examples:
 *   node tools/dump_curriculum.mjs                       # all subjects
 *   node tools/dump_curriculum.mjs Chemistry             # only subjects whose name contains "Chemistry"
 *   node tools/dump_curriculum.mjs Chemistry docs/guides/_chemistry-curriculum.json
 */
import { writeFileSync } from "node:fs";

const [filter, outFileArg] = process.argv.slice(2);
const outFile =
  outFileArg ||
  (filter
    ? `docs/guides/_${filter.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-curriculum.json`
    : "docs/guides/_curriculum.json");

const BASE = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_ROLE;
if (!BASE || !KEY) {
  console.error("Missing SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY in env.");
  process.exit(1);
}

const select =
  "id,name," +
  "topics(id,name,sort_order," +
  "subtopics(id,name,sort_order," +
  "learning_outcomes(id,code,statement,frequency_score)))";

const res = await fetch(`${BASE}/rest/v1/subjects?select=${encodeURIComponent(select)}`, {
  headers: { apikey: KEY, Authorization: `Bearer ${KEY}` },
});
const text = await res.text();
if (!res.ok) {
  console.error(`Failed (${res.status}): ${text}`);
  process.exit(1);
}

const byOrder = (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.name.localeCompare(b.name);
const byCode = (a, b) => String(a.code ?? "").localeCompare(String(b.code ?? ""), undefined, { numeric: true });

let subjects = JSON.parse(text);
if (filter) {
  const f = filter.toLowerCase();
  subjects = subjects.filter((s) => s.name.toLowerCase().includes(f));
}

// Sort everything into syllabus order so "topic 1" means topic 1.
subjects.sort((a, b) => a.name.localeCompare(b.name));
for (const s of subjects) {
  (s.topics ??= []).sort(byOrder);
  for (const t of s.topics) {
    (t.subtopics ??= []).sort(byOrder);
    for (const st of t.subtopics) (st.learning_outcomes ??= []).sort(byCode);
  }
}

writeFileSync(outFile, JSON.stringify(subjects, null, 2) + "\n");

// Human-readable summary to the console.
for (const s of subjects) {
  console.log(`\n${s.name}  (${s.id})`);
  s.topics.forEach((t, i) => {
    const los = t.subtopics.flatMap((st) => st.learning_outcomes).length;
    console.log(`  ${String(i + 1).padStart(2)}. ${t.name}  —  ${t.subtopics.length} subtopics, ${los} outcomes  (${t.id})`);
  });
}
console.log(`\nWrote ${outFile}`);
