#!/usr/bin/env node
/**
 * One-off: add a single approach-hint to each open-ended Experimental Chemistry
 * question (generated_questions.hint). Requires migration 0031 (hint column).
 * Matches questions by a distinctive phrase in the stem.
 *
 * Env: SUPABASE_URL (or NEXT_PUBLIC_SUPABASE_URL) + SUPABASE_SERVICE_ROLE_KEY.
 * Usage: node tools/add_experimental_hints.mjs
 */
const BASE = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_ROLE;
if (!BASE || !KEY) {
  console.error("Missing SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY in env.");
  process.exit(1);
}
const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };
const TOPIC = "26c35d55-6e0e-41ce-af41-f8b1801a57f2";

const HINTS = [
  ["36.4", "Match each volume to the right tool: one needs a single fixed volume, the other a variable volume read off a scale."],
  ["collect dry ammonia", "Compare ammonia's density with air, and remember it is very soluble in water — both decide the method."],
  ["cannot be used to dry ammonia", "Ammonia is basic. Which drying agent would react with it, and which one would not?"],
  ["calcium carbonate chips", "You need to measure the volume of gas AND the time."],
  ["sodium chloride and sand", "One dissolves in water, the other does not: dissolve, filter, then recover the salt."],
  ["Hydrated copper(II) sulfate", "It decomposes on strong heating, so don't evaporate to dryness — which method forms crystals gently?"],
  ["solid iodine and solid sodium chloride", "Iodine turns straight from solid to vapour on heating; describe heating it and where the pure solid re-forms."],
  ["Liebig condenser", "Say what the condenser does to the vapour, then recall the water-flow direction and where the thermometer bulb sits."],
  ["glass beads", "Think surface area for repeated condensing and evaporating; the liquid with the lower boiling point comes over first."],
  ["vegetable oil and water", "They are immiscible — name the apparatus and describe running off the lower layer, stopping at the boundary."],
  ["pencil rather than pen", "Pencil vs ink: which is insoluble in the solvent? And the spots must start above the solvent level."],
  ["retention factor", "Rf = distance moved by the substance / distance moved by the solvent front. Divide, give 2 s.f., no units."],
  ["black food colouring", "Match X's spots to the known Rf values; more than one spot means it is a mixture."],
  ["colourless amino acids", "The amino acids are colourless — what is sprayed on to make their spots show up?"],
  ["melting point of 122", "Pure means sharp, fixed values. Compare the sample's melting range and boiling point with the pure ones."],
  ["dissolved non-volatile impurities", "An impurity lowers one of them and raises the other, and spreads the melting over a range."],
  ["pharmaceutical drugs and food additives", "Think about harm from toxic impurities, and getting the right, safe dose."],
  ["Hydrogen gas can be collected over water", "Collection over water only suits a gas that does not dissolve — why does that fit hydrogen?"],
  ["Sulfur dioxide", "SO2 is acidic and denser than air: pick a drying agent that won't react, and a collection method for a dense gas."],
  ["aqueous suspension of insoluble chalk", "One mixture has an insoluble solid, the other a dissolved solid — each needs a different technique to get the water."],
];

const res = await fetch(
  `${BASE}/rest/v1/generated_questions?topic_id=eq.${TOPIC}&type=neq.mcq&select=id,stem`,
  { headers: H }
);
const qs = await res.json();
let done = 0;
for (const [needle, hint] of HINTS) {
  const q = qs.find((x) => (x.stem || "").includes(needle));
  if (!q) { console.error(`no match for: ${needle}`); continue; }
  const r = await fetch(`${BASE}/rest/v1/generated_questions?id=eq.${q.id}`, {
    method: "PATCH",
    headers: { ...H, Prefer: "return=minimal" },
    body: JSON.stringify({ hint }),
  });
  if (r.ok) done++; else console.error(`${q.id.slice(0, 8)} failed ${r.status}`);
}
console.log(`Added hints to ${done}/${HINTS.length} questions.`);
