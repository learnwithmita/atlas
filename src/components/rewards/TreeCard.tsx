import Link from "next/link";
import { GrowthTree, type Blossom } from "@/components/rewards/GrowthTree";
import { Card } from "@/components/ui/Card";
import { MasteryBar } from "@/components/ui/MasteryBar";
import { treeStage } from "@/lib/tree";

/** Home-screen glance at the student's tree. */
export function TreeCard({ xp, seed, blossoms }: { xp: number; seed: string; blossoms: Blossom[] }) {
  const stage = treeStage(xp);
  return (
    <Card className="p-5 mb-5 animate-fade-up">
      <Link href="/rewards" className="flex items-center gap-5 group">
        <GrowthTree xp={xp} seed={seed} blossoms={blossoms} className="w-32 sm:w-44 shrink-0" />
        <div className="flex-1 min-w-0">
          <h2 className="text-xl font-semibold text-ink group-hover:text-accent transition-colors">
            {xp === 0 ? "Plant your first leaf" : `Your ${stage.name.toLowerCase()}`}
          </h2>
          <p className="text-sm text-ink-2 mt-1 mb-3">
            {xp === 0
              ? "Answer one question and it sprouts."
              : stage.next
                ? `${stage.toNext} XP to ${stage.next.name.toLowerCase()}. Answer questions to grow it.`
                : "Fully grown."}
          </p>
          <MasteryBar value={stage.pct} />
        </div>
      </Link>
    </Card>
  );
}
