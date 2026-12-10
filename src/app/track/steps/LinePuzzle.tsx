import { useMemo, useState, type DragEvent } from "react";
import { CheckCircle2, GripVertical, ListChecks, Undo2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { stripComment } from "@/parser/normalize";
import type { ReflectInput } from "@/track/completion";
import { checkPuzzle, puzzleSlots, remainingCards, shuffledCards, type LineCard } from "@/track/linePuzzle";

const DRAG_TYPE = "text/plain";

/**
 * 「한 줄씩 내 말로」 설명 조각 퍼즐: 조각을 끌어다(또는 눌러 고른 뒤 빈칸을 눌러) 코드 줄 옆에 놓고 확인한다.
 * 맞은 조각은 고정, 틀린 조각은 꾸러미로 돌아간다. 놓은 조각 글은 input.lines[묶음 첫 줄] 에 둔다.
 */
export function LinePuzzle({ cards, code, seed, input, onInput, readOnly }: {
  cards: readonly LineCard[];
  code: string;
  seed: string;
  input: ReflectInput;
  onInput: (next: ReflectInput) => void;
  readOnly?: boolean;
}) {
  // 줄 끝 주석은 떼고 보인다: 주석이 설명 조각을 그대로 알려 주고, 좁은 칸에서 코드가 잘린다
  const source = code.split("\n").map((line) => stripComment(line).replace(/\s+$/, ""));
  const slots = useMemo(() => puzzleSlots(cards), [cards]);
  const order = useMemo(() => shuffledCards(slots, seed), [slots, seed]);
  const placed = input.lines ?? {};
  const checked = new Set(input.checkedLines ?? []);
  const pool = remainingCards(order, placed);
  const [picked, setPicked] = useState<string | null>(null);
  const [wrong, setWrong] = useState<readonly number[]>([]);
  const [over, setOver] = useState<number | null>(null);

  const toSolve = slots.filter((s) => !s.given);
  const solved = toSolve.filter((s) => checked.has(s.from)).length;
  const done = solved === toSolve.length;
  const unchecked = toSolve.some((s) => placed[s.from] !== undefined && !checked.has(s.from));

  const place = (text: string, from: number) => {
    if (readOnly || checked.has(from)) return;
    const lines: Record<string, string> = {};
    // 다른 칸에 놓았던 같은 조각은 옮긴다 (맞아서 고정된 칸은 그대로)
    for (const [k, v] of Object.entries(placed)) if (v !== text || checked.has(Number(k))) lines[k] = v;
    lines[from] = text;
    setPicked(null);
    setWrong((w) => w.filter((n) => n !== from));
    onInput({ ...input, lines });
  };
  const takeBack = (from: number) => {
    if (readOnly || checked.has(from)) return;
    const lines = { ...placed };
    delete lines[from];
    onInput({ ...input, lines });
  };
  const check = () => {
    const r = checkPuzzle(slots, placed, input.checkedLines ?? []);
    setWrong(r.wrong);
    onInput({ ...input, lines: r.lines, checkedLines: r.checked });
  };

  const onDrop = (e: DragEvent, from: number) => {
    e.preventDefault();
    setOver(null);
    const text = e.dataTransfer.getData(DRAG_TYPE);
    if (text && order.includes(text)) place(text, from);
  };

  return (
    <div className="mt-3 grid gap-4 @3xl:grid-cols-[minmax(0,1fr)_18rem] @3xl:items-start" data-testid="line-puzzle">
      {/* 설명 조각 꾸러미: 넓은 화면에서는 오른쪽에 붙어 따라온다 */}
      <aside className="rounded-xl border bg-muted/40 p-3 @3xl:sticky @3xl:top-2 @3xl:order-2" aria-label="설명 조각">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-sm font-semibold">설명 조각</h4>
          <span className="text-xs text-muted-foreground">맞춤 {solved} / {toSolve.length}</span>
        </div>
        {pool.length ? (
          <ul className="mt-2 flex flex-wrap gap-2 @3xl:flex-col">
            {pool.map((text) => (
              <li key={text}>
                <button
                  type="button"
                  draggable={!readOnly}
                  disabled={readOnly}
                  onDragStart={(e) => {
                    e.dataTransfer.setData(DRAG_TYPE, text);
                    e.dataTransfer.effectAllowed = "move";
                    setPicked(text);
                  }}
                  onClick={() => setPicked((p) => (p === text ? null : text))}
                  aria-pressed={picked === text}
                  className={cn(
                    "flex w-full cursor-grab items-start gap-1.5 rounded-lg border bg-card px-2.5 py-2 text-left text-sm leading-snug shadow-xs transition-colors break-keep hover:border-primary/60 active:cursor-grabbing",
                    picked === text && "border-primary bg-primary/10 ring-2 ring-primary/30",
                  )}
                  data-testid="puzzle-card"
                >
                  <GripVertical className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                  {text}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-muted-foreground">{done ? "조각을 모두 맞췄어요" : "조각을 모두 놓았어요. 확인을 눌러 보세요"}</p>
        )}
        {picked && <p className="mt-2 text-xs text-primary">고른 조각을 놓을 빈칸을 누르세요</p>}
        {!readOnly && !done && (
          <Button className="mt-3 w-full" onClick={check} disabled={!unchecked} data-testid="puzzle-check">
            <ListChecks className="size-4" />확인
          </Button>
        )}
        {wrong.length > 0 && (
          <p className="mt-2 flex items-start gap-1 text-xs text-destructive" role="status">
            <XCircle className="mt-0.5 size-3.5 shrink-0" />빨간 칸의 조각은 꾸러미로 돌아갔어요. 코드를 다시 읽고 놓아 보세요
          </p>
        )}
      </aside>

      <ol className="space-y-2 @3xl:order-1">
        {slots.map((s) => {
          const text = s.given ? s.text : placed[s.from];
          const ok = s.given || checked.has(s.from);
          const isWrong = !text && wrong.includes(s.from);
          const canDrop = !readOnly && !ok;
          return (
            <li key={s.from} className="grid gap-1.5 @xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] @xl:items-stretch @xl:gap-3" data-testid="puzzle-row">
              <pre className="overflow-x-auto rounded-md bg-muted px-2.5 py-1.5 text-sm leading-relaxed">
                {source.slice(s.from - 1, s.to).map((line, k) => (
                  <div key={k}><span className="mr-2 inline-block w-5 text-right text-muted-foreground select-none">{s.from + k}</span>{line}</div>
                ))}
              </pre>
              <div
                onDragOver={(e) => {
                  if (!canDrop) return;
                  e.preventDefault();
                  setOver(s.from);
                }}
                onDragLeave={() => setOver((o) => (o === s.from ? null : o))}
                onDrop={(e) => canDrop && onDrop(e, s.from)}
                onClick={() => picked && canDrop && place(picked, s.from)}
                className={cn(
                  "flex min-h-10 items-center gap-2 rounded-md border px-2.5 py-1.5 text-sm leading-snug break-keep",
                  s.given && "border-transparent bg-muted/50 text-muted-foreground",
                  !s.given && ok && "border-primary/50 bg-primary/5",
                  !ok && text && "border-solid bg-card",
                  !text && "border-dashed text-muted-foreground",
                  isWrong && "border-destructive bg-destructive/5",
                  over === s.from && "border-primary bg-primary/10",
                  picked && canDrop && "cursor-pointer hover:border-primary",
                )}
                data-testid="puzzle-slot"
                aria-label={`${s.from}번 줄 설명 칸`}
              >
                {text ? (
                  <>
                    <span className="flex-1">{s.given ? `보기 · ${text}` : `이 줄은 ${text}`}</span>
                    {!s.given && ok && <CheckCircle2 className="size-4 shrink-0 text-primary" aria-label="맞음" />}
                    {!ok && !readOnly && (
                      <Button variant="ghost" size="icon" className="size-7 shrink-0" onClick={(e) => { e.stopPropagation(); takeBack(s.from); }} aria-label="조각 빼기" title="조각 빼기">
                        <Undo2 className="size-4" />
                      </Button>
                    )}
                  </>
                ) : (
                  <span>{isWrong ? "다시 생각해 보세요 — 조각을 여기에 놓기" : "조각을 여기에 놓기"}</span>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
