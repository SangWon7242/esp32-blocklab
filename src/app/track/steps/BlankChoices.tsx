import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

/** 보기는 옮기지 않고 보면서 직접 쓴다. */
export function ChoiceChip({ text, used, testId }: { text: string; used: boolean; testId: string }) {
  return (
    <span
      className={cn("flex select-none items-center gap-1.5 rounded-lg border bg-card px-2.5 py-1.5 font-mono text-base", used && "border-dashed bg-muted text-muted-foreground")}
      draggable={false}
      onDragStart={(e) => e.preventDefault()}
      onCopy={(e) => e.preventDefault()}
      onCut={(e) => e.preventDefault()}
      onContextMenu={(e) => e.preventDefault()}
      role="img"
      aria-label={used ? `${text} (이미 씀)` : text}
      data-testid={testId}
      data-used={used ? "true" : undefined}
    >
      {used && <Check className="size-4 shrink-0 text-primary" aria-hidden="true" />}
      <span className="choice-text" data-text={text} aria-hidden="true" />
    </span>
  );
}

export function BlankChoices({ choices, used, left }: { choices: readonly string[]; used: readonly boolean[]; left: number }) {
  return (
    <section className="rounded-xl border bg-muted/40 p-3" aria-label="보기" data-testid="blank-choices">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3 className="font-semibold">보기 — 빈칸에 들어갈 코드</h3>
        <span className="text-sm text-muted-foreground">{left ? `남은 빈칸 ${left}개` : "빈칸을 모두 채웠어요"}</span>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">보기를 보고 빈칸에 직접 써요. 보기는 복사할 수 없어요</p>
      <ul className="mt-2 flex flex-wrap gap-2">
        {choices.map((text, i) => <li key={`${i}-${text}`}><ChoiceChip text={text} used={!!used[i]} testId="blank-choice" /></li>)}
      </ul>
    </section>
  );
}
