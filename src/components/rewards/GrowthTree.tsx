"use client";

import { useMemo, useState } from "react";
import { buildTree, treeStage, CENTER_X, GROUND_Y } from "@/lib/tree";
import { cn } from "@/lib/utils";

export type Blossom = { id: string; name: string; desc: string };

const LEAF = ["var(--leaf-1)", "var(--leaf-2)", "var(--leaf-3)"];
const PETAL = ["var(--petal-1)", "var(--petal-2)", "var(--petal-3)"];

/**
 * A student's growth tree. Each earned badge is a blossom; tapping one names it.
 * `blossoms` omitted = a quiet, non-interactive drawing.
 */
export function GrowthTree({
  xp,
  seed,
  blossoms = [],
  interactive = false,
  className,
}: {
  xp: number;
  seed: string;
  blossoms?: Blossom[];
  interactive?: boolean;
  className?: string;
}) {
  const stage = treeStage(xp);
  const tree = useMemo(() => buildTree(xp, seed), [xp, seed]);
  const [picked, setPicked] = useState<string | null>(null);
  const chosen = blossoms.find((b) => b.id === picked);

  // Spread blossoms across the crown; extras fall to the ground as petals.
  const step = Math.max(1, Math.floor(tree.tips.length / Math.max(1, blossoms.length)));
  const placed = blossoms.map((b, i) => {
    const tip = tree.tips.length > i ? tree.tips[(i * step) % tree.tips.length] : null;
    return {
      ...b,
      x: tip ? tip.x : CENTER_X + (i % 2 ? 1 : -1) * (28 + i * 11),
      y: tip ? tip.y : GROUND_Y + 8,
      petal: PETAL[i % PETAL.length],
    };
  });

  return (
    <figure className={cn("tree", className)}>
      <svg
        viewBox="0 0 400 360"
        className="w-full h-auto overflow-visible"
        role={interactive ? "group" : "img"}
        aria-label={`Your tree: ${stage.name}, ${xp} XP, ${blossoms.length} blossoms`}
      >
        {/* soil */}
        <ellipse cx={CENTER_X} cy={GROUND_Y + 8} rx={132} ry={11} fill="var(--soil)" />

        <g transform={`translate(${CENTER_X} ${GROUND_Y}) scale(${tree.scale}) translate(${-CENTER_X} ${-GROUND_Y})`}>
          {stage.index === 0 ? (
            <g className="tree-pop">
              <ellipse cx={CENTER_X} cy={GROUND_Y} rx={11} ry={8} fill="var(--bark)" />
              {xp > 0 && (
                <path
                  d={`M ${CENTER_X} ${GROUND_Y - 6} q 1 -14 9 -19`}
                  stroke="var(--leaf-1)"
                  strokeWidth={3}
                  fill="none"
                  strokeLinecap="round"
                />
              )}
            </g>
          ) : (
            <g className="tree-sway">
              {tree.branches.map((b, i) => (
                <path
                  key={i}
                  d={b.d}
                  pathLength={1}
                  className="tree-branch"
                  style={{ animationDelay: `${b.level * 0.16}s` }}
                  stroke="var(--bark)"
                  strokeWidth={b.width}
                  strokeLinecap="round"
                  fill="none"
                />
              ))}
              {tree.leaves.map((l, i) => (
                <g key={i} transform={`translate(${l.x} ${l.y}) rotate(${l.rot})`}>
                  <path
                    className="tree-leaf"
                    style={{ animationDelay: `${0.7 + (i % 40) * 0.022}s` }}
                    d={`M ${-l.r} 0 Q 0 ${-l.r * 0.95} ${l.r} 0 Q 0 ${l.r * 0.95} ${-l.r} 0 Z`}
                    fill={LEAF[l.tone]}
                  />
                </g>
              ))}
              {placed.map((b, i) => (
                <g key={b.id} transform={`translate(${b.x} ${b.y})`}>
                  <g
                    className={cn("tree-blossom", interactive && "cursor-pointer")}
                    style={{ animationDelay: `${1.5 + i * 0.12}s` }}
                    {...(interactive && {
                      role: "button",
                      tabIndex: 0,
                      "aria-label": `${b.name}: ${b.desc}`,
                      "aria-pressed": picked === b.id,
                      onClick: () => setPicked(picked === b.id ? null : b.id),
                      onKeyDown: (e: React.KeyboardEvent) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setPicked(picked === b.id ? null : b.id);
                        }
                      },
                    })}
                  >
                    {/* generous invisible hit area for fingers */}
                    <circle r={17} fill="transparent" />
                    <g className={picked === b.id ? "tree-picked" : undefined}>
                      {[0, 72, 144, 216, 288].map((a) => (
                        <ellipse key={a} cx={0} cy={-6} rx={4.6} ry={6.4} transform={`rotate(${a})`} fill={b.petal} />
                      ))}
                      <circle r={3.4} fill="var(--petal-heart)" />
                    </g>
                  </g>
                </g>
              ))}
            </g>
          )}
        </g>
      </svg>

      {interactive && (
        <figcaption className="min-h-11 text-center text-sm text-ink-2" aria-live="polite">
          {chosen ? (
            <>
              <span className="font-semibold text-ink">{chosen.name}.</span> {chosen.desc}
            </>
          ) : blossoms.length ? (
            "Each blossom is a badge you earned. Tap one."
          ) : (
            "Badges you earn will blossom here."
          )}
        </figcaption>
      )}
    </figure>
  );
}
