import { Sparkles } from "lucide-react";
import { LinkButton } from "@/components/ui/Button";

export function EmptyState() {
  return (
    <div className="max-w-lg mx-auto text-center py-16 animate-fade-up">
      <div className="h-16 w-16 mx-auto rounded-[20px] bg-accent-soft grid place-items-center mb-6">
        <Sparkles className="text-accent" size={28} />
      </div>
      <h2 className="text-2xl font-semibold text-ink mb-2">
        Let&apos;s map what you know
      </h2>
      <p className="text-ink-2 mb-8 leading-relaxed">
        Take a short diagnostic and Atlas builds your mastery map and a study
        plan.
      </p>
      <div className="flex flex-col sm:flex-row gap-3 justify-center">
        <LinkButton href="/practice" size="lg">
          Start diagnostic
        </LinkButton>
      </div>
    </div>
  );
}
