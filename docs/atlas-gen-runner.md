# Atlas content-generation runner (scheduled)

The daily cloud task follows these steps. It runs **once per invocation, for ONE
topic, then stops**. It NEVER uploads to Supabase or publishes to students — it
only opens a PR for Mita to review and approve.

## 1. Budget gate (do this first)
Call `get_usage`. Read the `plan.windows`.
- If **"Weekly · all models" percentUsed >= 75** (less than a 25% buffer left) →
  do nothing, create no branch/PR, exit with one line:
  `paused: weekly buffer reached (<25% left), resuming after reset`.
- If the **5-hour limit percentUsed >= 85** → exit the same way.
- Otherwise continue.

## 2. Pick the topic
Read `docs/guides/_chemistry-curriculum.json`. In syllabus order, find the first
topic that has **no** `docs/guides/chemistry-<slug>.md` yet. That is this run's
topic (note its topicId, subtopicIds, outcome codes). If every topic is done,
exit `all topics complete`.

## 3. Generate + validate (house standard: see .claude/skills/atlas-topic-content)
Work on a branch `atlas-gen/<slug>`.
1. **Notes** — `study-guide-agent` → `docs/guides/chemistry-<slug>.md`. Then
   `content-validator`. Fix flagged items and re-validate, up to 3 loops, until
   `VERDICT: PASS`. Leave any `[NEEDS SOURCE]` in place for Mita.
2. **Flashcards** — `flashcard-writer` from the validated notes →
   `docs/guides/chemistry-<slug>-flashcards.md`.
3. **Questions** — `question-writer` → `-questions.json` + `-mcq.json` (25 + 25).
   Then `chem-checker`; fix + re-check up to 3 loops until PASS.
4. **Diagram specs** — `diagram-spec-writer` → `docs/guides/_<slug>-diagrams.json`.
   Then `chem-checker` on the specs. Render only the `vector` specs to **SVG**
   (no `qlmanage`/PNG — the cloud runner is Linux). Leave `art` specs as
   ready-to-paste prompts for Mita.

Models: writers and checkers are **Sonnet** by default (see each agent's
frontmatter). A calc-heavy topic may be regenerated with an Opus model override
if the checker keeps failing — but default is Sonnet to protect the budget.

## 4. Review packet
Assemble `docs/guides/_<slug>-review.html`: flags/`[NEEDS SOURCE]`/unresolved
checker items at the TOP, then the notes, the flashcard list, the questions, and
the diagram SVGs inline.

## 5. Open the PR
Commit the branch and open (or update) a PR titled `Draft: <Topic name>` whose
body links the review packet and lists what passed / what still needs Mita's
eyes. **Stop. Do not upload or publish.**

## After Mita approves (manual, local)
Render the vector diagrams to PNG masters with `qlmanage` + `sips`, generate any
`art` images from the prompts, then run the `tools/upload_*.mjs` scripts and the
summary registration — the existing per-topic steps.
