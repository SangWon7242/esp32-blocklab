import { useEffect, useMemo, useRef, useState, type DragEvent, type ReactNode } from "react";
import { Check, CheckCircle2, GripVertical, ListChecks, Undo2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CODE_FONT_FAMILY, CODE_FONT_SIZE_DEFAULT, CODE_FONT_SIZE_VAR } from "@/host/codeFontSize";
import { cn } from "@/lib/utils";
import { checkCodeBlanks, codeBlankPieces, codeBlanks, type CodeBlank } from "@/track/codeBlanks";
import type { ReflectInput } from "@/track/completion";

/** 코드 조각을 끌 때 싣는 종류 (다른 끌어 놓기와 섞이지 않게) */
const PIECE_TYPE = "application/x-blocklab-reflect-piece";

const KEYWORDS = new Set([
  "from", "import", "as", "def", "return", "if", "elif", "else", "while", "for", "in", "not", "and", "or", "is",
  "break", "continue", "pass", "global", "try", "except", "finally", "with", "lambda",
]);
const CONSTANTS = new Set(["True", "False", "None"]);
const TOKEN = /(#.*$)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(\b\d+(?:\.\d+)?\b|\b0x[0-9a-fA-F]+\b)|([A-Za-z_]\w*)(?=\s*\()|([A-Za-z_]\w*)/g;

/** 코드 편집기(CodeMirror 기본 색)와 같은 색으로 한 조각을 칠한다 (주석 · 글 · 숫자 · 낱말) */
export function highlight(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(TOKEN)) {
    const i = m.index;
    if (i > last) out.push(text.slice(last, i));
    const [all, comment, str, num, , word] = m;
    const cls = comment ? "text-[#940]"
      : str ? "text-[#a11]"
        : num ? "text-[#164]"
          : word && KEYWORDS.has(word) ? "text-[#708]"
            : word && CONSTANTS.has(word) ? "text-[#219]" : undefined;
    out.push(cls ? <span key={i} className={cls}>{all}</span> : all);
    last = i + all.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

type Placed = Readonly<Record<string, string>>;

/** 비어 있지 않은 칸만 남긴다 (빼낸 조각은 기록에서도 지운다) */
function compact(placed: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(placed).filter(([, t]) => t));
}

/**
 * 성찰 「한 줄씩」 코드 빈칸: 완성 코드를 코드 편집기와 같은 밝은 모양으로 보여 주고 몇 곳만 빈칸으로 비운다.
 * 학생은 아래 코드 조각을 빈칸으로 끌어다 놓거나, 빈칸을 누른 뒤 조각을 누른다 (빈칸을 고르지 않으면 맨 위 빈 칸부터).
 * 넣은 조각을 누르면 빠져서 조각 칸으로 돌아간다. Ctrl+Z · 되돌리기는 바로 앞 옮기기를 되돌린다 (맞힌 칸은 그대로).
 * 조각의 「썼음」 표시는 늘 지금 빈칸에 든 조각으로 센다. 넣은 조각은 input.codeBlanks[줄], 맞은 줄은 input.checkedBlanks.
 */
export function CodeBlanks({ code, input, onInput, readOnly }: {
  code: string;
  input: ReflectInput;
  onInput: (next: ReflectInput) => void;
  readOnly?: boolean;
}) {
  const blanks = useMemo(() => codeBlanks(code), [code]);
  const pieces = useMemo(() => codeBlankPieces(blanks, code), [blanks, code]);
  const placed: Placed = input.codeBlanks ?? {};
  const checked = new Set(input.checkedBlanks ?? []);
  const [wrong, setWrong] = useState<readonly number[]>([]);
  /** 고른 빈칸 (조각을 누르면 여기로) */
  const [active, setActive] = useState<number | null>(null);
  /** 되돌리기: 옮기기 전의 빈칸들 (이 화면에서만) */
  const [history, setHistory] = useState<readonly Placed[]>([]);
  const [note, setNote] = useState<string | null>(null);

  const solved = blanks.filter((b) => checked.has(b.line)).length;
  const done = blanks.length > 0 && solved === blanks.length;
  const open = (b: CodeBlank) => !checked.has(b.line);
  const canCheck = blanks.some((b) => open(b) && placed[b.line]);
  const used = new Set(Object.values(placed).filter(Boolean));

  const commit = (next: Record<string, string>) => {
    setHistory((h) => [...h, placed].slice(-50));
    setNote(null);
    onInput({ ...input, codeBlanks: compact(next) });
  };

  /** text 조각을 line 칸에 넣는다. 다른 칸에 있던 같은 조각은 옮겨 오고, 그 칸에 있던 조각은 조각 칸으로 돌아간다 */
  const place = (line: number, text: string) => {
    if (readOnly || checked.has(line)) return;
    const next: Record<string, string> = { ...placed };
    for (const [l, t] of Object.entries(next)) if (t === text && !checked.has(Number(l))) delete next[l];
    next[line] = text;
    setWrong((w) => w.filter((n) => n !== line));
    const after = blanks.find((b) => b.line > line && open(b) && !next[b.line]) ?? blanks.find((b) => open(b) && !next[b.line]);
    setActive(after?.line ?? null);
    commit(next);
  };
  const takeOut = (line: number) => {
    const next: Record<string, string> = { ...placed };
    delete next[line];
    setWrong((w) => w.filter((n) => n !== line));
    setActive(line);
    commit(next);
  };
  const pick = (text: string) => {
    const target = active !== null && blanks.some((b) => b.line === active && open(b))
      ? active
      : blanks.find((b) => open(b) && !placed[b.line])?.line;
    if (target === undefined) {
      setNote("빈칸이 다 찼어요. 바꾸고 싶은 칸의 조각을 먼저 눌러 빼요");
      return;
    }
    place(target, text);
  };
  const undo = () => {
    const prev = history.at(-1);
    if (!prev) return;
    // 그사이 맞힌 칸은 맞힌 조각 그대로 둔다
    const restored: Record<string, string> = { ...prev };
    for (const line of checked) if (placed[line]) restored[line] = placed[line];
    for (const [l, t] of Object.entries(restored)) if (!checked.has(Number(l)) && Object.entries(restored).some(([o, u]) => o !== l && u === t && checked.has(Number(o)))) delete restored[l];
    // 방금 비워진 칸을 고른 칸으로 (다음에 누르는 조각이 그 칸으로)
    const emptied = blanks.find((b) => open(b) && placed[b.line] && !restored[b.line]);
    setActive(emptied?.line ?? null);
    setHistory((h) => h.slice(0, -1));
    setWrong([]);
    setNote(null);
    onInput({ ...input, codeBlanks: compact(restored) });
  };
  const check = () => {
    const r = checkCodeBlanks(blanks, placed, input.checkedBlanks ?? []);
    setWrong(r.wrong);
    setActive(null);
    setNote(null);
    onInput({ ...input, checkedBlanks: r.checked });
  };

  // Ctrl+Z (맥은 Cmd+Z): 조각을 넣은 뒤 그 조각은 흐려져 포커스가 빠지므로 화면 전체에서 듣는다. 글 칸 안에서는 글 칸의 되돌리기
  const undoRef = useRef(undo);
  undoRef.current = undo;
  useEffect(() => {
    if (readOnly) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "z" || !(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey) return;
      if (e.target instanceof HTMLElement && e.target.closest("input, textarea, [contenteditable=true], .cm-editor")) return;
      e.preventDefault();
      undoRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [readOnly]);
  const dragOver = (e: DragEvent) => {
    if (!e.dataTransfer.types.includes(PIECE_TYPE)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
  };

  const byLine = new Map(blanks.map((b) => [b.line, b]));
  const lines = code.replace(/\n+$/, "").split("\n");

  const slot = (b: CodeBlank) => {
    const text = placed[b.line];
    const ok = checked.has(b.line);
    const bad = wrong.includes(b.line);
    const selected = !readOnly && !ok && active === b.line;
    return (
      <button
        type="button"
        disabled={readOnly || ok}
        onClick={() => (text ? takeOut(b.line) : setActive(b.line))}
        onDragOver={dragOver}
        onDrop={(e) => {
          const piece = e.dataTransfer.getData(PIECE_TYPE);
          if (!piece) return;
          e.preventDefault();
          place(b.line, piece);
        }}
        aria-label={`${b.line}번 줄 빈칸`}
        aria-pressed={selected}
        style={{ minWidth: `${Math.max(b.answer.length, 3) + 2}ch` }}
        className={cn(
          "mx-0.5 inline-block rounded-md border-2 bg-background px-[0.5ch] text-left align-middle leading-normal whitespace-pre transition-colors disabled:cursor-default",
          ok ? "border-emerald-500 bg-emerald-50"
            : bad ? "border-destructive bg-red-50"
              : text ? "border-foreground/30 hover:border-primary"
                : "border-dashed border-muted-foreground/40 hover:border-primary",
          selected && "border-primary ring-2 ring-primary/30",
        )}
        data-testid="code-blank"
        data-state={ok ? "ok" : bad ? "wrong" : undefined}
      >
        {text ? highlight(text) : "\u00a0"}
      </button>
    );
  };

  return (
    <div className="mt-3 space-y-3" data-testid="code-blanks">
      {!readOnly && !done && (
        <section className="sticky top-0 z-10 rounded-xl border bg-muted/60 p-3 backdrop-blur" aria-label="코드 조각" data-testid="code-pieces">
          <p className="text-sm text-muted-foreground break-keep">
            조각을 빈칸으로 끌어다 놓거나, 빈칸을 누른 뒤 조각을 눌러요. 넣은 조각을 누르면 다시 빠져요.
          </p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {pieces.map((text) => {
              const isUsed = used.has(text);
              return (
                <li key={text}>
                  <button
                    type="button"
                    draggable={!isUsed}
                    disabled={isUsed}
                    onDragStart={(e) => {
                      e.dataTransfer.setData(PIECE_TYPE, text);
                      e.dataTransfer.effectAllowed = "move";
                    }}
                    onClick={() => pick(text)}
                    className={cn(
                      "flex cursor-grab items-center gap-1.5 rounded-lg border bg-card px-2.5 py-1.5 font-mono text-base shadow-xs transition-colors hover:border-primary/60 active:cursor-grabbing",
                      isUsed && "cursor-default border-dashed bg-muted text-muted-foreground shadow-none hover:border-border",
                    )}
                    style={{ fontFamily: CODE_FONT_FAMILY }}
                    data-testid="code-piece"
                    data-used={isUsed ? "true" : undefined}
                  >
                    {isUsed ? <Check className="size-4 shrink-0 text-primary" aria-label="넣음" /> : <GripVertical className="size-4 shrink-0 text-muted-foreground" />}
                    <span className="whitespace-pre">{text}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          {note && <p className="mt-2 text-sm text-primary" role="status">{note}</p>}
        </section>
      )}
      <div
        className="overflow-x-auto rounded-lg border bg-background text-foreground"
        style={{ fontFamily: CODE_FONT_FAMILY, fontSize: `var(${CODE_FONT_SIZE_VAR}, ${CODE_FONT_SIZE_DEFAULT}px)`, fontVariantLigatures: "none" }}
      >
        <ol className="min-w-max py-2">
          {lines.map((raw, i) => {
            const n = i + 1;
            const b = byLine.get(n);
            return (
              <li key={n} className={cn("flex items-center pr-4 leading-[2.1]", b && "bg-sky-50/70")}>
                <span className="mr-3 w-12 shrink-0 self-stretch border-r bg-muted/50 pr-3 text-right text-muted-foreground select-none">{n}</span>
                <span className="whitespace-pre">
                  {b ? <>{highlight(b.before)}{slot(b)}{highlight(b.after)}</> : highlight(raw)}
                </span>
                {b && checked.has(n) && <CheckCircle2 className="ml-3 size-4 shrink-0 text-emerald-600" aria-label="맞음" />}
              </li>
            );
          })}
        </ol>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        {!readOnly && !done && (
          <>
            <Button onClick={check} disabled={!canCheck} data-testid="code-blanks-check">
              <ListChecks className="size-4" />확인
            </Button>
            <Button variant="outline" onClick={undo} disabled={!history.length} data-testid="code-blanks-undo">
              <Undo2 className="size-4" />되돌리기
            </Button>
          </>
        )}
        <span className="text-sm text-muted-foreground">맞춤 {solved} / {blanks.length}</span>
        {done && <span className="flex items-center gap-1 text-sm text-primary" role="status"><CheckCircle2 className="size-4" />빈칸을 모두 맞혔어요</span>}
        {!done && wrong.length > 0 && (
          <span className="flex items-center gap-1 text-sm text-destructive" role="status">
            <XCircle className="size-4" />빨간 칸의 조각을 눌러 빼고 다른 조각을 넣어 보세요. 줄 끝 # 뒤의 말이 힌트예요
          </span>
        )}
      </div>
    </div>
  );
}
