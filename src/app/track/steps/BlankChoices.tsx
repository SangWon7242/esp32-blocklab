import { Check, GripVertical } from "lucide-react";
import { CODE_DROP_TYPE } from "@/components/editor/CodePanel";
import { cn } from "@/lib/utils";

/**
 * 「코드로 다시 쓰기」 빈칸 단계의 보기 조각. 조각을 코드의 점선 빈칸으로 끌어다 놓거나 누르면 고른(없으면 맨 위) 빈칸에 들어간다.
 * 이미 코드에 들어간 조각은 흐리게 (그래도 다시 누를 수 있다 — 잘못 넣은 줄을 바꿀 때)
 */
export function BlankChoices({ choices, used, left, message, onPick }: {
  choices: readonly string[];
  used: readonly boolean[];
  /** 아직 빈 빈칸 수 */
  left: number;
  /** 넣을 곳이 없을 때 등 한 줄 안내 */
  message?: string | null;
  onPick(text: string): void;
}) {
  return (
    <section className="rounded-xl border bg-muted/40 p-3" aria-label="보기" data-testid="blank-choices">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3 className="font-semibold">보기 — 빈칸에 들어갈 코드 조각</h3>
        <span className="text-sm text-muted-foreground">{left ? `남은 빈칸 ${left}개` : "빈칸을 모두 채웠어요"}</span>
      </div>
      <p className="mt-1 text-sm text-muted-foreground break-keep">
        조각을 빈칸으로 끌어다 놓거나, 빈칸을 누른 뒤 조각을 눌러요. 넣은 조각을 누르면 다시 빠져요.
      </p>
      <ul className="mt-2 flex flex-wrap gap-2">
        {choices.map((text, i) => (
          <li key={`${i}-${text}`}>
            <button
              type="button"
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData(CODE_DROP_TYPE, text);
                e.dataTransfer.setData("text/plain", text);
                e.dataTransfer.effectAllowed = "copy";
              }}
              // 고른 빈칸은 편집기 상태(선택)에 남는다. 조각을 넣으면 편집기가 다시 포커스를 받아 Ctrl+Z 가 바로 된다
              // (mousedown 을 막으면 끌기가 시작되지 않는다)
              onClick={() => onPick(text)}
              className={cn(
                "flex cursor-grab items-center gap-1.5 rounded-lg border bg-card px-2.5 py-1.5 text-left font-mono text-base shadow-xs transition-colors hover:border-primary/60 active:cursor-grabbing",
                used[i] && "border-dashed bg-muted text-muted-foreground shadow-none",
              )}
              data-testid="blank-choice"
              data-used={used[i] ? "true" : undefined}
            >
              {used[i] ? <Check className="size-4 shrink-0 text-primary" /> : <GripVertical className="size-4 shrink-0 text-muted-foreground" />}
              {text}
            </button>
          </li>
        ))}
      </ul>
      {message && <p className="mt-2 text-sm text-primary" role="status">{message}</p>}
    </section>
  );
}
