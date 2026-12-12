"use client";

import { useEffect, useState } from "react";
import { Check, RotateCcw, X } from "lucide-react";
import { useInView } from "./useInView";
import { cn } from "@/lib/utils";

const ANSWER =
  "Water moves into the cell by osmosis because the water potential is higher outside. The cell swells and bursts.";
const POINTS = [
  { got: true, text: "Water potential is higher outside the cell than inside" },
  { got: true, text: "Water enters the cell by osmosis" },
  { got: false, text: "Water crosses the partially permeable cell membrane" },
];
// Steps: 1..3 reveal mark points, 4 shows the score and the advice.
const DONE = POINTS.length + 1;

/** A worked example that types an answer, then marks it point by point. */
export function MarkingDemo() {
  const [ref, { seen, still }] = useInView<HTMLDivElement>();
  const [typed, setTyped] = useState(0);
  const [step, setStep] = useState(0);
  const [run, setRun] = useState(0);

  useEffect(() => {
    if (!seen) return;
    const timers: number[] = [];
    const typing = still ? 0 : 1900;
    const start = performance.now();
    const type = window.setInterval(() => {
      const t = typing ? Math.min(1, (performance.now() - start) / typing) : 1;
      setTyped(Math.round(ANSWER.length * t));
      if (t === 1) window.clearInterval(type);
    }, 30);
    for (let i = 1; i <= DONE; i++) {
      timers.push(window.setTimeout(() => setStep(i), still ? 0 : typing + i * 650));
    }
    return () => {
      window.clearInterval(type);
      timers.forEach(window.clearTimeout);
    };
  }, [seen, still, run]);

  function replay() {
    setTyped(0);
    setStep(0);
    setRun((r) => r + 1);
  }

  return (
    <div ref={ref} className="rounded-[28px] border border-hairline bg-surface shadow-lg p-6 sm:p-9 text-left">
      <div className="flex items-baseline justify-between gap-4">
        <p className="text-sm text-ink-3">Example question, Biology</p>
        <p className="text-sm text-ink-3">[3 marks]</p>
      </div>
      <h3 className="text-xl text-ink mt-2">
        Explain why a red blood cell bursts when placed in distilled water.
      </h3>

      {/* The untyped remainder is kept invisible so nothing jumps while typing. */}
      <p className="mt-4 rounded-[14px] bg-surface-2 p-4 text-[15px] leading-relaxed text-ink">
        <span className="sr-only">{ANSWER}</span>
        <span aria-hidden>
          {ANSWER.slice(0, typed)}
          {typed < ANSWER.length && <span className="border-l-2 border-accent animate-pulse" />}
          <span className="invisible">{ANSWER.slice(typed)}</span>
        </span>
      </p>

      <ul className="mt-4 space-y-2">
        {POINTS.map((p, i) => (
          <li
            key={p.text}
            className={cn(
              "flex items-start gap-3 rounded-[14px] border px-4 py-3 text-[15px] transition-all duration-500",
              step > i ? "opacity-100 translate-x-0" : "opacity-0 -translate-x-3",
              p.got ? "border-mint/40 bg-mint/10" : "border-danger/30 bg-danger/5"
            )}
          >
            {p.got ? (
              <Check size={18} className="text-mint shrink-0 mt-0.5" aria-label="Awarded" />
            ) : (
              <X size={18} className="text-danger shrink-0 mt-0.5" aria-label="Missed" />
            )}
            <span className="text-ink">{p.text}</span>
          </li>
        ))}
      </ul>

      <div
        className={cn(
          "mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 transition-all duration-500",
          step >= DONE ? "opacity-100 translate-y-0" : "opacity-0 translate-y-2"
        )}
      >
        <p className="text-4xl font-semibold text-accent tabular-nums">2/3</p>
        <p className="flex-1 min-w-48 text-[15px] text-ink-2">
          Name the <strong className="text-ink">partially permeable membrane</strong> to earn the last mark.
        </p>
        <button
          onClick={replay}
          disabled={step < DONE}
          className="inline-flex items-center gap-1.5 rounded-full border border-hairline px-3.5 py-2 text-sm text-ink-2 hover:border-accent hover:text-accent transition-colors"
        >
          <RotateCcw size={14} /> Replay
        </button>
      </div>
    </div>
  );
}
