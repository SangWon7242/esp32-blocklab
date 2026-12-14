import { useMemo, useRef, useState, type ReactNode } from "react";
import { CheckCircle2, ListChecks, XCircle } from "lucide-react";
import { toast } from "sonner";
import { ChoiceChip } from "./BlankChoices";
import { Button } from "@/components/ui/button";
import { CODE_FONT_FAMILY, CODE_FONT_SIZE_DEFAULT, CODE_FONT_SIZE_VAR } from "@/host/codeFontSize";
import { cn } from "@/lib/utils";
import { blankShape, checkCodeBlanks, codeBlankPieces, codeBlanks, type CodeBlank } from "@/track/codeBlanks";
import type { ReflectInput } from "@/track/completion";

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

/** 보기를 보며 빈칸에 직접 쓰고 줄마다 확인한다. */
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
  const inputs = useRef<Record<number, HTMLInputElement | null>>({});
  const solved = blanks.filter((b) => checked.has(b.line)).length;
  const done = blanks.length > 0 && solved === blanks.length;
  const canCheck = blanks.some((b) => !checked.has(b.line) && placed[b.line]?.trim());
  const used = new Set(Object.values(placed).filter(Boolean).map(blankShape));
  const check = () => {
    const r = checkCodeBlanks(blanks, placed, input.checkedBlanks ?? []);
    setWrong(r.wrong);
    onInput({ ...input, checkedBlanks: r.checked });
  };
  const blockTransfer = (e: React.SyntheticEvent) => {
    e.preventDefault();
    toast.info("보기를 보고 직접 써 보세요", { id: "write-code" });
  };

  const byLine = new Map(blanks.map((b) => [b.line, b]));
  const lines = code.replace(/\n+$/, "").split("\n");

  const slot = (b: CodeBlank) => {
    const text = placed[b.line];
    const ok = checked.has(b.line);
    const bad = wrong.includes(b.line);
    // 예전 칸 모양 그대로: 빈 칸은 점선, 쓴 칸은 실선 + 코드 색. 글자는 뒤의 거울 글이 그리고 입력 칸은 투명하게 위에 얹는다
    return (
      <span
        style={{ minWidth: `${Math.max(b.answer.length, 3) + 2}ch` }}
        className={cn(
          "relative mx-0.5 inline-block rounded-md border-2 bg-background pl-[0.5ch] pr-[1ch] text-left align-middle leading-normal whitespace-pre transition-colors",
          ok ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40"
            : bad ? "border-destructive bg-red-50 dark:bg-red-950/40"
              : text ? "border-foreground/30 hover:border-primary"
                : "border-dashed border-muted-foreground/40 hover:border-primary",
          !readOnly && !ok && "cursor-text focus-within:border-solid focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/30",
        )}
      >
        <span aria-hidden="true">{text ? highlight(text) : "\u00a0"}</span>
        <input
          ref={(el) => { inputs.current[b.line] = el; }}
          value={text ?? ""}
          readOnly={readOnly || ok}
          onChange={(e) => {
            setWrong((w) => w.filter((n) => n !== b.line));
            onInput({ ...input, codeBlanks: compact({ ...placed, [b.line]: e.target.value }) });
          }}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          onBeforeInput={(e) => {
            if (["insertFromPaste", "insertFromDrop", "insertFromYank"].includes((e.nativeEvent as InputEvent).inputType)) blockTransfer(e);
          }}
          onPaste={blockTransfer}
          onDrop={blockTransfer}
          onKeyDown={(e) => {
            if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
            e.preventDefault();
            const next = blanks.find((item) => item.line > b.line && !checked.has(item.line));
            if (next) inputs.current[next.line]?.focus();
            else if (canCheck && !readOnly) check();
          }}
          aria-label={`${b.line}번 줄 빈칸`}
          className={cn(
            "absolute inset-0 size-full bg-transparent pl-[0.5ch] pr-0 text-transparent caret-foreground outline-none selection:bg-primary/25 [font:inherit] [letter-spacing:inherit]",
            (readOnly || ok) && "cursor-default",
          )}
          data-testid="code-blank"
          data-state={ok ? "ok" : bad ? "wrong" : undefined}
        />
      </span>
    );
  };

  return (
    <div className="mt-3 space-y-3" data-testid="code-blanks">
      {!readOnly && !done && (
        <section className="sticky top-0 z-10 rounded-xl border bg-muted/60 p-3 backdrop-blur" aria-label="코드 조각" data-testid="code-pieces">
          <h3 className="font-semibold">보기 — 빈칸에 들어갈 코드</h3>
          <p className="text-sm text-muted-foreground">보기를 보고 빈칸에 직접 써요. 보기는 복사할 수 없어요</p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {pieces.map((text) => <li key={text}><ChoiceChip text={text} used={used.has(blankShape(text))} testId="code-piece" /></li>)}
          </ul>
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

          </>
        )}
        <span className="text-sm text-muted-foreground">맞춤 {solved} / {blanks.length}</span>
        {done && <span className="flex items-center gap-1 text-sm text-primary" role="status"><CheckCircle2 className="size-4" />빈칸을 모두 맞혔어요</span>}
        {!done && wrong.length > 0 && (
          <span className="flex items-center gap-1 text-sm text-destructive" role="status">
            <XCircle className="size-4" />빨간 칸의 글을 고쳐 보세요. 줄 끝 # 뒤의 말이 힌트예요
          </span>
        )}
      </div>
    </div>
  );
}
