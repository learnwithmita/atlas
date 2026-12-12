"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { GrowthTree } from "@/components/rewards/GrowthTree";
import { MasteryBar } from "@/components/ui/MasteryBar";
import { StreakFlame } from "@/components/ui/StreakFlame";
import { treeStage } from "@/lib/tree";
import type { Reward } from "@/lib/gamification";

const SEEN_KEY = "atlas-seen-badges";

/** Counts from 0 to `to`; jumps straight there if the user prefers less motion. */
function useCountUp(to: number, ms = 900) {
  const [v, setV] = useState(0);
  useEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = still ? 1 : Math.min(1, (now - start) / ms);
      setV(Math.round(to * (1 - Math.pow(1 - t, 3))));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, ms]);
  return v;
}

/**
 * The end-of-session payoff: XP counts up, the tree is redrawn, and any badge
 * this browser has not celebrated yet is announced.
 */
export function SessionReward({ reward }: { reward: Reward }) {
  const xp = useCountUp(reward.xpGained);
  const stage = treeStage(reward.xp);
  const [fresh, setFresh] = useState<Reward["badges"]>([]);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      try {
        const raw = localStorage.getItem(SEEN_KEY);
        const seen: string[] = raw ? JSON.parse(raw) : [];
        const unseen = reward.badges.filter((b) => !seen.includes(b.id));
        // First visit with a long history: don't replay every old badge.
        if (raw || unseen.length <= 2) setFresh(unseen);
        localStorage.setItem(SEEN_KEY, JSON.stringify(reward.badges.map((b) => b.id)));
      } catch {
        /* storage blocked: skip the badge announcement */
      }
    });
    return () => cancelAnimationFrame(id);
  }, [reward]);

  return (
    <div className="mb-6 rounded-[20px] border border-hairline bg-surface p-5 text-center">
      <GrowthTree xp={reward.xp} seed={reward.seed} blossoms={reward.badges} className="mx-auto max-w-64" />
      <p className="text-3xl font-semibold text-ink tabular-nums" aria-live="polite">
        +{xp} XP
      </p>
      <p className="mt-1 text-sm text-ink-2">
        {stage.next
          ? `${stage.name}. ${stage.toNext} XP to ${stage.next.name.toLowerCase()}.`
          : `${stage.name}. Your tree is fully grown.`}
      </p>
      <div className="mt-3">
        <MasteryBar value={stage.pct} />
      </div>
      <div className="mt-3 flex items-center justify-center gap-2 text-sm text-ink-2">
        <StreakFlame days={reward.streak} size="sm" /> day streak
      </div>
      {fresh.length > 0 && (
        <ul className="mt-4 space-y-2">
          {fresh.map((b, i) => (
            <li
              key={b.id}
              className="animate-fade-up rounded-[14px] bg-flame-soft px-4 py-2.5 text-sm text-ink"
              style={{ animationDelay: `${1.4 + i * 0.15}s` }}
            >
              <span className="font-semibold">New blossom: {b.name}.</span> {b.desc}
            </li>
          ))}
        </ul>
      )}
      <Link href="/rewards" className="mt-4 inline-block text-sm font-medium text-accent hover:underline">
        See your tree and badges
      </Link>
    </div>
  );
}
