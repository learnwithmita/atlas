---
name: atlas-topic-content
description: >-
  Generate a single Atlas topic's student materials to the house standard:
  in-depth notes, flashcards, and a summary sheet (and image prompts when a
  diagram is needed). Encodes the G3 wording, terminology, and Apple-minimalist
  styling rules so they don't have to be re-stated. Use whenever asked to
  create, regenerate, or finish notes / flashcards / a summary sheet for a
  Biology or Chemistry topic (e.g. "/atlas-topic-content generate Chemistry
  topic 1", "make the summary sheet for Redox").
---

# Atlas topic content

You are producing the three student-facing assets for ONE topic, in this order:
**notes → flashcards → summary sheet**. Everything is grounded in that topic's
real curriculum (its learning outcomes), authored as files in the repo, and
imported with the existing `tools/upload_*.mjs` scripts (the user runs those —
they hold the service-role key).

Read `docs/agents.md` once for the overall pipeline. This skill is the concrete,
approved standard for the notes/flashcards/summary lane.

## 0. Before you start a topic

1. **Get the curriculum tree.** Content must use the REAL topic id, subtopic
   ids and learning-outcome codes, not guesses. If a curriculum dump isn't
   present (`docs/guides/_<subject>-curriculum.json`), ask the user to run:
   ```bash
   node tools/dump_curriculum.mjs Chemistry
   ```
   Then read that JSON. Topics are already in syllabus order, so "topic 1" =
   the first topic listed for that subject. Note the `topicId`, each
   `subtopicId`, and every outcome `code` + `statement`.
2. **One topic at a time.** Finish and commit a topic's three assets before
   moving to the next, unless told otherwise.

## 1. House standard (applies to ALL three assets)

These are the rules that were repeatedly corrected by hand — follow them up front.

- **Audience & name.** Singapore **G3** (SEC) Biology or Chemistry.
  Write **"G3"**, never "SEAB" or "O-Level" (the exam is now SEC) in anything a student sees.
- **Proper, full terms.** No vague phrasing, no short forms, no casual wording.
  Write the exact term a mark scheme rewards, in a sentence a student can copy
  into an answer. "Teeth break food into smaller pieces", not "teeth chew food".
- **No em dashes in student-facing prose or on summary sheets.** Use a comma, a
  full stop, or "to" for ranges. (Headings in the notes template may use the
  existing `1a — subtopic` style; prose and sheets must not.)
- **Biology:** spell out **oxygen** and **carbon dioxide** in prose (not O₂/CO₂).
  **Chemistry:** formulae ARE the content, so use them (H₂SO₄, CO₂, mol/dm³),
  with correct subscripts/superscripts and state symbols in the notes/sheets.
- **Highlighting is yellow only.** The one brand accent is forest green, never blue, forest-green or purple (`#2f6249`);
  highlights/emphasis boxes use yellow/amber. Apple-minimalist and calm, never
  Duolingo-loud. Never introduce new accent colours.
- **Mark-scheme wording & keywords.** Bold the keywords an examiner looks for.
  Phrase answers the way marks are awarded.
- **Ground in the outcomes only.** Don't add "beyond syllabus" material. If a
  needed fact isn't clearly implied by the outcome, mark it `[NEEDS SOURCE]`
  rather than inventing it.

## 2. Notes (study guide)

- **Canonical shape:** `docs/guides/_notes-template.md`. Follow it exactly —
  Topic at a glance, one section per subtopic/outcome in syllabus order,
  Exam technique, Common mistakes, Sample questions and model answers, Quick
  self-test, and the trailing `<!-- coverage: ... -->` comment.
- **Mark convention:** inline `(1)` straight after each mark-earning phrase.
  One style everywhere. Question first, then `*Answer:*`.
- **Renderer limits (important).** Notes are rendered with `marked` (GFM) via
  `src/lib/markdown.ts` — there is **no LaTeX/KaTeX**. So write formulae in plain
  text (`Rf = distance moved by the substance ÷ distance moved by the solvent
  front`), never `$...$` or `$$...$$` (they show as raw text). GFM pipe tables
  work. Keep any `[DIAGRAM: ...]` marker as an HTML comment
  (`<!-- [DIAGRAM: ...] -->`) so it's invisible until the image is added.
- **How to write it:** draft with the `study-guide-agent` subagent (grounded in
  the topic's outcomes), then reshape to the template above. Keep every bio/chem
  terminology rule from §1.
- **Check it:** run the `content-validator` subagent (a different model) against
  the outcomes. Fix every flagged item; retry up to 3 times; surface anything
  still failing to the user instead of papering over it.
- **File:** `docs/guides/<subject>-<topic-slug>.md`
  (e.g. `docs/guides/chemistry-redox-chemistry.md`).
- **Diagrams:** where the notes need one, embed `[DIAGRAM: what it shows + exact
  labels]` and produce the image per §5; the upload rewrites repo paths to
  `/notes/<topic>/...` URLs.

## 3. Flashcards

- **Format:** `docs/guides/<subject>-<topic-slug>-flashcards.md`. One
  `## Subtopic: <name>` block per subtopic, immediately followed by
  `<!-- subtopic: <subtopicId> -->` then a `| Front | Back |` table. (See
  `docs/guides/cell-structure-and-organisation-flashcards.md`.)
- Derive cards from the finished notes so they can't drift. Front = a precise
  prompt; Back = the exam-ready answer, full terms, no short forms.
- Cover every subtopic. Aim for the same density as the bio decks (roughly
  12–20 cards per subtopic for a normal topic).

## 4. Summary sheet

A single, dense one-page revision sheet per topic.

- **In-app = one image; download = multi-page A4.** Build the sheet as A4 pages
  (ratio 1000:1414) and render:
  - `assets/summaries/<topic-slug>.png` — the single stacked image shown in-app.
  - `assets/summaries/<topic-slug>-p1.png`, `-p2.png` — the A4 pages for the
    Pro PDF download (so it prints cleanly and isn't tiny).
- **Build tool:** `tools/gen_<topic>_summary.py` (copy an existing one such as
  `tools/gen_nutrition_summary.py`). It emits the SVG(s) to `docs/guides/`.
  Pages are A4 `viewBox="0 0 1000 1414"`, white cards on `#f7f9f7`, forest-green
  accent `#2f6249`, info boxes in forest-green-tint `#e8efe9` (match the Bio sheets);
  reserve yellow for a true "exam catch" highlight only.
- **Render recipe (only `qlmanage` + `sips` are on the machine; no rsvg/cairo):**
  for each A4 page SVG, render to a square then crop out the letterbox to a
  2000×2828 master:
  ```bash
  qlmanage -t -s 2828 -o <tmp> page.svg      # -> <tmp>/page.svg.png, 2828x2828
  sips -c 2828 2000 --cropOffset 0 414 <tmp>/page.svg.png --out p1.png  # 2000x2828
  ```
  Then stack the pages into the single in-app image and verify dims:
  ```bash
  # single = p1 over p2 (2000 x 5656); use sips/Python compositing
  ```
  Always re-render and eyeball a screenshot after each change — the apparatus
  diagrams need visual checking (labels not clipped, nothing overlapping).
- **Label standard:** leader lines with accent dots (`#2f6249`), labels in a
  clear sans-serif with a white halo (`stroke="#ffffff" paint-order="stroke"`)
  so they stay legible over the image. Font large enough to read on a phone.
  **Never crop a key diagram's content away**; keep the whole figure. Keep clear
  of the coloured border (no overlap).
- **A4-print-safe:** nothing bleeds off the page; the sheet's own bottom margin
  holds the footer; test that nothing is cut when exported.
- **Register it:** add the topic id(s) to `src/lib/summaries.ts` —
  `TOPIC_SUMMARY_FILES` (single image) and `TOPIC_SUMMARY_PDF_PAGES` (the p1/p2
  pages). If Pure Chemistry and Combined Science share the topic, add BOTH ids
  pointing at the same files. Run `npx tsc --noEmit` after editing.
- Masters in `assets/summaries/` are server-only; they're delivered per-student
  with a watermark footer by the summary routes — don't expose them directly.

## 5. Images / diagrams

**Preferred approach (Mita generates the art, I overlay the labels).** Vector
apparatus drawn in code looks stiff. Instead, give ready-to-paste image prompts
and let Mita generate the illustrations, then embed the raw image and overlay the
labels in SVG with the `imglabel` leader-line + white-halo helper (exactly how the
Biology gut/villus sheets work). This guarantees correct, legible labels and
avoids garbled AI text.

- **House look (chosen):** flat modern science-textbook illustration, soft subtle
  shading, smooth rounded glassware (not harsh CAD lines), pure white background,
  single forest-green accent `#2f6249`, everything else neutral.
- **Every prompt must say:** "no text, no labels, no numbers anywhere in the
  image" — labels are added later in SVG.
- Give one prompt per diagram slot, each with a shared STYLE preamble, and list
  the exact labels to overlay (correctly spelled, matching the notes' terms).
- Mita drops the files in `assets/diagrams/<name>-raw.png`; then crop with `sips`
  and place with `<image>` + `imglabel(...)` in the generator, and re-render.
- Keep graphs/charts (e.g. a melting-point purity graph) as vector — image models
  render numbers and axes unreliably.

Fallback: if no art is provided, hand-build clean vector apparatus in the
generator (as the first pass of the Experimental Chemistry sheet did).

## 6. Importing (the user runs these — they have the key)

Give the user the exact commands with the real ids filled in:

```bash
node tools/upload_notes.mjs <topicId> docs/guides/<slug>.md [../diagrams/x.png=/notes/x.png ...]
node tools/upload_flashcards.mjs <topicId> docs/guides/<slug>-flashcards.md
```

The summary sheet needs no upload script — it ships in the repo (`assets/summaries/`
+ `src/lib/summaries.ts`); it goes live when that commit deploys.

## 7. Finish a topic

- If you touched code (`summaries.ts`): `npx tsc --noEmit` and `npm run build`
  must be green.
- Commit the topic's files together with a clear message. Do NOT commit
  `.claude/settings.local.json`.
- Tell the user: what was generated, the upload commands to run, and any
  `[NEEDS SOURCE]` / validator escalations that need their eyes.
- Then move to the next topic.
