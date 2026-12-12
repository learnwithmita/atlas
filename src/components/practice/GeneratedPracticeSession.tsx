"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, ChevronDown, Lightbulb, RefreshCw, Sparkles, X } from "lucide-react";
import type { MarkResult } from "@/lib/gemini";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { MathText } from "@/components/ui/MathText";
import { recordActivity } from "@/app/(app)/actions";
import { SessionReward } from "@/components/rewards/SessionReward";
import type { Reward } from "@/lib/gamification";
import { UpgradeDialog } from "@/components/pricing/UpgradeDialog";
import { cn } from "@/lib/utils";

export type McqOpt = { label: string; text: string; correct: boolean; rationale: string | null };
export type GenQuestion = {
  id: string;
  bankId?: string | null;
  stem: string;
  marks: number;
  type: string;
  commandWords: string[];
  topic: string;
  topicId: string | null;
  source?: string | null;
  imageUrl?: string | null;
  options?: McqOpt[] | null;
  hasHint?: boolean;
};

type QState = {
  answer: string;
  result: MarkResult | null;
  marking: boolean;
  open: boolean;
  selected: string | null; // MCQ chosen option label
  hint: string | null;
  hintLoading: boolean;
};

const blank: QState = {
  answer: "",
  result: null,
  marking: false,
  open: false,
  selected: null,
  hint: null,
  hintLoading: false,
};

function buildStates(qs: GenQuestion[]): Record<string, QState> {
  return Object.fromEntries(qs.map((q) => [q.id, { ...blank }]));
}

export function GeneratedPracticeSession({
  questions,
  onRegenerate,
}: {
  questions: GenQuestion[];
  onRegenerate: () => void;
}) {
  const router = useRouter();
  const [states, setStates] = useState<Record<string, QState>>(() => buildStates(questions));
  const [done, setDone] = useState(false);
  const [reward, setReward] = useState<Reward | null>(null);
  const [upgrade, setUpgrade] = useState<string | null>(null);

  // Reset when a new set of questions arrives (render-phase reset pattern) so
  // `states` always has an entry for every current question.
  const sig = questions.map((q) => q.id).join("|");
  const [prevSig, setPrevSig] = useState(sig);
  if (sig !== prevSig) {
    setPrevSig(sig);
    setStates(buildStates(questions));
    setDone(false);
    setReward(null);
  }

  const totals = useMemo(() => {
    let awarded = 0;
    let max = 0;
    let marked = 0;
    for (const q of questions) {
      max += q.marks;
      const r = states[q.id]?.result;
      if (r) {
        awarded += r.awarded;
        marked += 1;
      }
    }
    return { awarded, max, marked };
  }, [states, questions]);

  function set(id: string, patch: Partial<QState>) {
    setStates((s) => ({ ...s, [id]: { ...s[id], ...patch } }));
  }

  function selectMcq(q: GenQuestion, label: string) {
    const st = states[q.id] ?? blank;
    if (st.result || !q.options) return; // already answered
    const correct = !!q.options.find((o) => o.label === label)?.correct;
    set(q.id, {
      selected: label,
      result: {
        awarded: correct ? q.marks : 0,
        max: q.marks,
        missingPoints: [],
        awardedPoints: [],
        errorType: "none",
        modelAnswer: "",
        improvedAnswer: "",
        feedback: "",
      },
    });
  }

  async function getHint(q: GenQuestion) {
    const st = states[q.id] ?? blank;
    if (st.hint || st.hintLoading) return;
    set(q.id, { hintLoading: true });
    try {
      const res = await fetch("/api/hint", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bankId: q.bankId ?? null }),
      });
      const data = await res.json();
      if (res.ok) set(q.id, { hint: data.hint });
      else if (res.status === 402) setUpgrade(data.error ?? "Daily hint limit reached.");
      else set(q.id, { hint: null });
    } catch {
      set(q.id, { hint: null });
    } finally {
      set(q.id, { hintLoading: false });
    }
  }

  async function mark(q: GenQuestion) {
    const st = states[q.id] ?? blank;
    if (!st.answer.trim() || st.marking) return;
    set(q.id, { marking: true });
    try {
      const res = await fetch("/api/mark-open", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stem: q.stem, marks: q.marks, answer: st.answer, topicId: q.topicId, bankId: q.bankId ?? null }),
      });
      const data = await res.json();
      if (res.ok) set(q.id, { result: data });
      else if (res.status === 402 && data.upgrade) setUpgrade(data.error ?? null);
      else
        set(q.id, {
          result: { awarded: 0, max: q.marks, missingPoints: [], awardedPoints: [], errorType: "none", modelAnswer: "", improvedAnswer: "", feedback: data.error ?? "Marking failed." },
        });
    } finally {
      set(q.id, { marking: false });
    }
  }

  async function finish() {
    const r = await recordActivity(10 + totals.awarded, 5);
    setReward(r.reward ?? null);
    setDone(true);
  }

  if (done) {
    return (
      <div className="max-w-md mx-auto text-center py-16">
        <div className="h-16 w-16 mx-auto rounded-full bg-mint/15 grid place-items-center mb-6">
          <Check className="text-mint" size={30} strokeWidth={3} />
        </div>
        <h2 className="text-2xl font-semibold text-ink mb-1">Paper complete</h2>
        <p className="text-ink-2 mb-6">
          You scored {totals.awarded}/{totals.max}. Generate another for a fresh set.
        </p>
        {reward && <SessionReward reward={reward} />}
        <div className="flex gap-2 justify-center">
          <Button onClick={onRegenerate}>
            <RefreshCw size={16} /> New paper
          </Button>
          <Button variant="secondary" onClick={() => router.push("/learn")}>
            Home
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <UpgradeDialog open={!!upgrade} message={upgrade} onClose={() => setUpgrade(null)} />
      {questions.map((q, i) => {
        const st = states[q.id] ?? blank;
        const r = st.result;
        const isMcq = q.type === "mcq" && !!(q.options && q.options.length);
        return (
          <div key={q.id} className="rounded-[18px] border border-hairline bg-surface p-5">
            <div className="flex items-start justify-between gap-3 mb-2">
              <div className="flex flex-wrap gap-2 items-center">
                <span className="text-sm font-semibold text-ink-3">Q{i + 1}</span>
                {q.topic && <Badge>{q.topic}</Badge>}
                {q.commandWords.map((c) => (
                  <Badge key={c} tone="accent" className="capitalize">
                    {c}
                  </Badge>
                ))}
              </div>
              <span className="text-sm text-ink-2 shrink-0">
                [{q.marks} {q.marks === 1 ? "mark" : "marks"}]
              </span>
            </div>
            <p className="text-[15px] text-ink mb-3">
              <MathText>{q.stem}</MathText>
            </p>
            {q.source && (
              <p className="text-xs text-ink-3 -mt-2 mb-3">Source: {q.source}</p>
            )}
            {q.imageUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={q.imageUrl}
                alt=""
                className="mb-3 max-h-64 w-auto rounded-[12px] border border-hairline bg-white"
              />
            )}

            {isMcq ? (
              <div className="space-y-2">
                {q.options!.map((o) => {
                  const chosen = st.selected === o.label;
                  const good = !!r && o.correct;
                  const bad = !!r && chosen && !o.correct;
                  return (
                    <button
                      key={o.label}
                      disabled={!!r}
                      onClick={() => selectMcq(q, o.label)}
                      className={cn(
                        "w-full text-left rounded-[14px] border p-3 text-[15px] flex gap-2.5 items-start transition disabled:cursor-default",
                        good
                          ? "answer-right border-mint bg-mint/10"
                          : bad
                            ? "answer-wrong border-danger bg-danger/10"
                            : chosen && !r
                              ? "border-accent"
                              : "border-hairline hover:border-accent"
                      )}
                    >
                      <span className="font-semibold text-ink-3 shrink-0">{o.label}.</span>
                      <span className="text-ink flex-1">
                        <MathText>{o.text}</MathText>
                      </span>
                      {good && <Check size={16} className="text-mint shrink-0 mt-0.5" />}
                      {bad && <X size={16} className="text-danger shrink-0 mt-0.5" />}
                    </button>
                  );
                })}
                {r && (
                  <div className="result-in rounded-[12px] bg-surface-2/60 p-3">
                    <p className="text-sm font-semibold text-ink mb-1">
                      {r.awarded > 0 ? "Correct" : "Not quite"} · {r.awarded}/{r.max}
                    </p>
                    {(() => {
                      const chosenOpt = q.options!.find((o) => o.label === st.selected);
                      const correctOpt = q.options!.find((o) => o.correct);
                      const note = r.awarded > 0 ? correctOpt?.rationale : chosenOpt?.rationale;
                      return (
                        <>
                          {note && (
                            <p className="text-sm text-ink-2">
                              <MathText>{note}</MathText>
                            </p>
                          )}
                          {r.awarded === 0 && correctOpt && (
                            <p className="text-sm text-ink-2 mt-1">
                              Correct answer:{" "}
                              <span className="font-medium text-ink">{correctOpt.label}</span>
                            </p>
                          )}
                        </>
                      );
                    })()}
                  </div>
                )}
              </div>
            ) : (
              <>
                <textarea
                  value={st.answer}
                  onChange={(e) => set(q.id, { answer: e.target.value })}
                  disabled={!!r}
                  rows={4}
                  placeholder="Write your answer in plain text…"
                  className="w-full rounded-[14px] border border-hairline bg-surface-2 p-3 text-[15px] text-ink outline-none focus:border-accent resize-none disabled:opacity-70"
                />
                {!r && (
                  <p className="mt-1.5 text-xs text-ink-3">
                    Type formulas in plain text — no subscripts or symbols needed.
                    e.g. <span className="font-medium text-ink-2">H2SO4</span>,{" "}
                    <span className="font-medium text-ink-2">Al2O3</span>,{" "}
                    <span className="font-medium text-ink-2">mol/dm3</span>; use{" "}
                    <span className="font-medium text-ink-2">-&gt;</span> for →.
                  </p>
                )}
                {!r && (
                  <div className="mt-3 flex items-center gap-2">
                    <Button size="sm" disabled={!st.answer.trim() || st.marking} onClick={() => mark(q)}>
                      {st.marking ? "Marking…" : "Mark my answer"}
                    </Button>
                    {q.hasHint && !st.hint && (
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={st.hintLoading}
                        onClick={() => getHint(q)}
                      >
                        <Lightbulb size={14} /> {st.hintLoading ? "…" : "Hint"}
                      </Button>
                    )}
                  </div>
                )}
                {st.hint && (
                  <div className="mt-3 rounded-[12px] border border-amber-300 bg-amber-50 p-3 flex gap-2">
                    <Lightbulb size={15} className="text-amber-500 shrink-0 mt-0.5" />
                    <p className="text-sm text-ink-2">
                      <MathText>{st.hint}</MathText>
                    </p>
                  </div>
                )}
                {r && (
                  <div className="result-in mt-3 rounded-[14px] bg-surface-2/60 p-4">
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-2xl font-semibold text-ink tabular-nums">
                        {r.awarded}
                        <span className="text-ink-3 text-base"> / {r.max}</span>
                      </span>
                      {r.errorType !== "none" && (
                        <Badge tone="flame">
                          <span className="capitalize">{r.errorType}</span>
                        </Badge>
                      )}
                    </div>
                    {r.awardedPoints.map((p, j) => (
                      <p key={`a${j}`} className="flex gap-2 text-sm text-ink mb-1">
                        <Check size={15} className="text-mint shrink-0 mt-0.5" /> {p}
                      </p>
                    ))}
                    {r.missingPoints.map((p, j) => (
                      <p key={`m${j}`} className="flex gap-2 text-sm text-ink-2 mb-1">
                        <X size={15} className="text-danger shrink-0 mt-0.5" /> {p}
                      </p>
                    ))}
                    {r.feedback && <p className="text-sm text-ink-2 mt-2">{r.feedback}</p>}
                    {(r.improvedAnswer || r.modelAnswer) && (
                      <>
                        <button
                          onClick={() => set(q.id, { open: !st.open })}
                          className="mt-3 flex items-center gap-1.5 text-sm font-medium text-accent"
                        >
                          <ChevronDown size={15} className={cn("transition-transform", st.open && "rotate-180")} />
                          {st.open ? "Hide" : "Show"} model answer
                        </button>
                        {st.open && (
                          <div className="mt-2 space-y-2">
                            {r.improvedAnswer && (
                              <div className="rounded-[12px] bg-accent-soft p-3">
                                <p className="text-xs font-semibold uppercase text-accent mb-1 flex items-center gap-1.5">
                                  <Sparkles size={11} /> Your answer, improved
                                </p>
                                <p className="text-sm text-ink">
                                  <MathText>{r.improvedAnswer}</MathText>
                                </p>
                              </div>
                            )}
                            {r.modelAnswer && (
                              <div className="rounded-[12px] border border-hairline p-3">
                                <p className="text-xs font-semibold uppercase text-ink-3 mb-1">Model answer</p>
                                <p className="text-sm text-ink-2">
                                  <MathText>{r.modelAnswer}</MathText>
                                </p>
                              </div>
                            )}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        );
      })}

      <div className="flex items-center justify-between rounded-[18px] border border-hairline bg-surface p-5 sticky bottom-4">
        <span className="text-ink font-medium">
          {totals.marked}/{questions.length} marked ·{" "}
          <span className="tabular-nums">
            {totals.awarded}/{totals.max}
          </span>
        </span>
        <Button onClick={finish} disabled={totals.marked === 0}>
          Finish <ArrowRight size={16} />
        </Button>
      </div>
    </div>
  );
}
