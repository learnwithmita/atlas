"use client";

import { useEffect, useState } from "react";
import { GrowthTree } from "@/components/rewards/GrowthTree";
import { useInView } from "./useInView";
import { cn } from "@/lib/utils";

const STEPS = [
  { label: "First week", xp: 180 },
  { label: "First month", xp: 950 },
  { label: "Exam season", xp: 3800 },
];
const BLOSSOMS = [
  { id: "a", name: "First Steps", desc: "" },
  { id: "b", name: "Warming Up", desc: "" },
  { id: "c", name: "Sharpshooter", desc: "" },
  { id: "d", name: "On a Roll", desc: "" },
  { id: "e", name: "Century", desc: "" },
  { id: "f", name: "Topic Master", desc: "" },
];

/** The growth tree, stepping through how it looks as a student keeps going. */
export function TreeShowcase() {
  const [ref, { seen, still }] = useInView<HTMLDivElement>();
  const [picked, setPicked] = useState<number | null>(null);
  const [auto, setAuto] = useState(0);
  const index = picked ?? (still ? STEPS.length - 1 : auto);

  useEffect(() => {
    if (!seen || still || picked !== null || auto >= STEPS.length - 1) return;
    const t = window.setTimeout(() => setAuto((a) => a + 1), 3000);
    return () => window.clearTimeout(t);
  }, [seen, still, picked, auto]);

  return (
    <div ref={ref} className="grid md:grid-cols-2 items-center gap-10">
      <div>
        <h2 className="text-4xl font-semibold text-ink">Every answer grows your tree.</h2>
        <p className="text-lg text-ink-2 mt-4 leading-relaxed">
          Practising earns points. Your tree grows with them, and each badge you
          earn opens as a blossom. It never shrinks, so a quiet week costs you
          nothing.
        </p>
        <div className="mt-7 flex flex-wrap gap-2" role="group" aria-label="Tree stages">
          {STEPS.map((s, i) => (
            <button
              key={s.label}
              onClick={() => setPicked(i)}
              aria-pressed={index === i}
              className={cn(
                "rounded-full border px-4 py-2 text-sm font-medium transition-colors",
                index === i
                  ? "border-accent bg-accent text-white"
                  : "border-hairline text-ink-2 hover:border-accent hover:text-accent"
              )}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>
      <div className="min-h-[18rem]">
        {seen && (
          <GrowthTree
            key={index}
            xp={STEPS[index].xp}
            seed="atlas-landing"
            blossoms={BLOSSOMS.slice(0, (index + 1) * 2)}
            className="mx-auto max-w-md"
          />
        )}
      </div>
    </div>
  );
}
