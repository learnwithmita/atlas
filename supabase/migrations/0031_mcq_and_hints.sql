-- MCQ options and a single approach-hint for the AI question bank.
--
-- generated_questions already carries structured questions (stem + mark scheme
-- + model answer). This adds two optional columns so the same table can also
-- hold multiple-choice questions and a one-line hint for open-ended ones.
--
--   options : jsonb array, MCQ only. Each entry:
--             { "label": "A", "text": "...", "correct": true|false,
--               "rationale": "why this option is right/wrong" }
--   hint    : text, open-ended only. One short "how to approach" hint,
--             revealed on demand (rate-limited by tier) so it stays a nudge,
--             not the answer.

alter table generated_questions
  add column if not exists options jsonb,
  add column if not exists hint text;

comment on column generated_questions.options is
  'MCQ options [{label,text,correct,rationale}]; null for non-MCQ questions.';
comment on column generated_questions.hint is
  'One short approach hint for open-ended questions; revealed on demand.';
