/**
 * The growth tree: a deterministic, procedurally drawn plant whose size follows
 * a student's XP. It only ever grows (no penalties). The shape is seeded per
 * student, so every tree is a little different and stays the same on reload.
 */

export const TREE_STAGES = [
  { name: "Seed", xp: 0 },
  { name: "Sprout", xp: 30 },
  { name: "Seedling", xp: 150 },
  { name: "Sapling", xp: 400 },
  { name: "Young tree", xp: 900 },
  { name: "Tree", xp: 1800 },
  { name: "Full bloom", xp: 3500 },
] as const;

export function treeStage(xp: number) {
  let i = 0;
  while (i < TREE_STAGES.length - 1 && xp >= TREE_STAGES[i + 1].xp) i++;
  const next = TREE_STAGES[i + 1] ?? null;
  const span = next ? next.xp - TREE_STAGES[i].xp : 1;
  const frac = next ? (xp - TREE_STAGES[i].xp) / span : 1;
  return {
    index: i,
    name: TREE_STAGES[i].name,
    next,
    toNext: next ? next.xp - xp : 0,
    pct: Math.round(Math.min(1, frac) * 100),
    /** overall growth 0..1, used to size the drawing */
    growth: Math.min(1, (i + frac) / (TREE_STAGES.length - 1)),
  };
}

export type Branch = { d: string; width: number; level: number };
export type Leaf = { x: number; y: number; r: number; rot: number; tone: 0 | 1 | 2 };
export type Point = { x: number; y: number };

export const GROUND_Y = 318;
export const CENTER_X = 200;

/** Small fast seeded RNG (mulberry32) over a string hash. */
function rng(seed: string) {
  let a = 2166136261;
  for (let i = 0; i < seed.length; i++) a = Math.imul(a ^ seed.charCodeAt(i), 16777619);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Rounded so server and browser render identical markup (no hydration drift).
const n = (v: number) => Math.round(v * 10) / 10;

export function buildTree(xp: number, seed: string) {
  const { growth, index } = treeStage(xp);
  const rand = rng(seed);
  const branches: Branch[] = [];
  const leaves: Leaf[] = [];
  const tips: Point[] = [];

  const depth = index === 0 ? 0 : Math.min(5, 1 + Math.floor(growth * 5));
  const trunk = 30 + growth * 52;
  const baseW = 3 + growth * 15;
  const leafR = 5 + Math.min(1, growth * 1.6) * 3;
  const inner: (Point & { spread: number })[] = [];

  function addLeaves(x: number, y: number, count: number, spread: number) {
    for (let i = 0; i < count; i++) {
      leaves.push({
        x: n(x + (rand() - 0.5) * spread),
        y: n(y + (rand() - 0.5) * spread),
        r: n(leafR * (0.75 + rand() * 0.55)),
        rot: Math.round(rand() * 360),
        tone: Math.floor(rand() * 3) as 0 | 1 | 2,
      });
    }
  }

  function grow(x: number, y: number, angle: number, len: number, level: number) {
    const ex = x + Math.sin(angle) * len;
    const ey = y - Math.cos(angle) * len;
    const bend = (rand() - 0.5) * len * 0.22;
    const cx = (x + ex) / 2 + Math.cos(angle) * bend;
    const cy = (y + ey) / 2 + Math.sin(angle) * bend;
    branches.push({
      d: `M ${n(x)} ${n(y)} Q ${n(cx)} ${n(cy)} ${n(ex)} ${n(ey)}`,
      width: n(Math.max(1.2, baseW * Math.pow(0.66, level))),
      level,
    });

    if (level >= depth) {
      tips.push({ x: n(ex), y: n(ey) });
      return;
    }
    if (level === depth - 1) inner.push({ x: cx, y: cy, spread: 14 });

    const spread = 0.42 + rand() * 0.24;
    const kids = rand() < 0.28 && level < 3 ? [-spread, 0.04, spread] : [-spread, spread];
    for (const off of kids) {
      grow(ex, ey, angle * 0.82 + off + (rand() - 0.5) * 0.22, len * (0.72 + rand() * 0.1), level + 1);
    }
  }

  if (index > 0) grow(CENTER_X, GROUND_Y, (rand() - 0.5) * 0.08, trunk, 0);

  // Share a fixed leaf budget across every tip, so no side of a big tree is bare.
  const perTip = Math.max(3, Math.min(depth <= 1 ? 4 : 7, Math.floor(280 / Math.max(1, tips.length))));
  for (const t of tips) addLeaves(t.x, t.y, perTip, 22 + growth * 16);
  for (const t of inner) addLeaves(t.x, t.y, 2, t.spread);

  // Keep the whole crown inside the 400 x 360 frame.
  let halfW = 1;
  let height = 1;
  for (const l of leaves) {
    halfW = Math.max(halfW, Math.abs(l.x - CENTER_X) + l.r * 2);
    height = Math.max(height, GROUND_Y - l.y + l.r * 2);
  }
  const scale = n(Math.min(1, 188 / halfW, 304 / height) * 100) / 100;

  return { branches, leaves, tips, scale };
}
