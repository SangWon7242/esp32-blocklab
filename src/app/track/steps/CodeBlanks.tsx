import { useMemo, useRef, useState, type ReactNode } from "react";
import { CheckCircle2, ListChecks, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CODE_FONT_FAMILY, CODE_FONT_SIZE_DEFAULT, CODE_FONT_SIZE_VAR } from "@/host/codeFontSize";
import { cn } from "@/lib/utils";
import { checkCodeBlanks, codeBlanks } from "@/track/codeBlanks";
import type { ReflectInput } from "@/track/completion";

/** 두 번 틀린 칸은 비우고 정답을 흐리게 보여 줘 보고 따라 쓰게 한다 */
const SHOW_ANSWER_AFTER = 2;

const KEYWORDS = new Set([
  "from", "import", "as", "def", "return", "if", "elif", "else", "while", "for", "in", "not", "and", "or", "is",
  "break", "continue", "pass", "global", "try", "except", "finally", "with", "lambda",
]);
const CONSTANTS = new Set(["True", "False", "None"]);
const TOKEN = /(#.*$)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(\b\d+(?:\.\d+)?\b|\b0x[0-9a-fA-F]+\b)|([A-Za-z_]\w*)(?=\s*\()|([A-Za-z_]\w*)/g;

/** 코드 편집기(CodeMirror 기본 색)와 같은 색으로 한 조각을 칠한다 (주석 · 글 · 숫자 · 낱말) */
function highlight(text: string): ReactNode[] {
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

/**
 * 성찰 「한 줄씩」 코드 빈칸 채우기: 완성 코드를 코드 편집기와 같은 밝은 모양으로 보여 주고 몇 곳만 빈칸으로 비운다. 학생은 빈칸에 코드를 써 넣고 확인한다.
 * 맞은 칸은 초록으로 고정, 틀린 칸은 빨갛게 (글은 남긴다). 쓴 글은 input.codeBlanks[줄], 맞은 줄은 input.checkedBlanks.
 */
export function CodeBlanks({ code, input, onInput, readOnly }: {
  code: string;
  input: ReflectInput;
  onInput: (next: ReflectInput) => void;
  readOnly?: boolean;
}) {
  const blanks = useMemo(() => codeBlanks(code), [code]);
  const typed = input.codeBlanks ?? {};
  const checked = new Set(input.checkedBlanks ?? []);
  const [wrong, setWrong] = useState<readonly number[]>([]);
  const [misses, setMisses] = useState<Readonly<Record<number, number>>>({});
  const refs = useRef(new Map<number, HTMLInputElement>());

  const solved = blanks.filter((b) => checked.has(b.line)).length;
  const done = blanks.length > 0 && solved === blanks.length;
  const canCheck = blanks.some((b) => !checked.has(b.line) && typed[b.line]?.trim());

  const type = (line: number, text: string) => {
    setWrong((w) => w.filter((n) => n !== line));
    onInput({ ...input, codeBlanks: { ...typed, [line]: text } });
  };
  const check = () => {
    const r = checkCodeBlanks(blanks, typed, input.checkedBlanks ?? []);
    const nextMisses = { ...misses };
    for (const line of r.wrong) nextMisses[line] = (nextMisses[line] ?? 0) + 1;
    // 두 번째로 틀린 칸은 비워서 흐린 정답(placeholder)이 보이게 한다 — 보고 따라 쓰기
    const cleared = { ...typed };
    for (const line of r.wrong) if (nextMisses[line] === SHOW_ANSWER_AFTER) cleared[line] = "";
    setWrong(r.wrong);
    setMisses(nextMisses);
    onInput({ ...input, codeBlanks: cleared, checkedBlanks: r.checked });
  };
  const focusNext = (line: number) => {
    const next = blanks.find((b) => b.line > line && !checked.has(b.line));
    if (next) refs.current.get(next.line)?.focus();
    else if (canCheck) check();
  };

  const byLine = new Map(blanks.map((b) => [b.line, b]));
  const lines = code.replace(/\n+$/, "").split("\n");

  return (
    <div className="mt-3 space-y-3" data-testid="code-blanks">
      <div
        className="overflow-x-auto rounded-lg border bg-background text-foreground"
        style={{ fontFamily: CODE_FONT_FAMILY, fontSize: `var(${CODE_FONT_SIZE_VAR}, ${CODE_FONT_SIZE_DEFAULT}px)`, fontVariantLigatures: "none" }}
      >
        <ol className="min-w-max py-2">
          {lines.map((raw, i) => {
            const n = i + 1;
            const b = byLine.get(n);
            const ok = checked.has(n);
            const bad = wrong.includes(n);
            return (
              <li key={n} className={cn("flex items-center pr-4 leading-[2.1]", b && "bg-sky-50/70")}>
                <span className="mr-3 w-12 shrink-0 self-stretch border-r bg-muted/50 pr-3 text-right text-muted-foreground select-none">{n}</span>
                <span className="whitespace-pre">
                  {b ? (
                    <>
                      {highlight(b.before)}
                      <input
                        ref={(el) => {
                          if (el) refs.current.set(n, el);
                          else refs.current.delete(n);
                        }}
                        aria-label={`${n}번 줄 빈칸`}
                        value={ok ? b.answer : typed[n] ?? ""}
                        readOnly={readOnly || ok}
                        onChange={(e) => type(n, e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            focusNext(n);
                          }
                        }}
                        placeholder={(misses[n] ?? 0) >= SHOW_ANSWER_AFTER ? b.answer : undefined}
                        spellCheck={false}
                        autoCapitalize="off"
                        autoComplete="off"
                        style={{ width: `${Math.max(b.answer.length, 3) + 2}ch` }}
                        className={cn(
                          "mx-0.5 rounded-md border-2 bg-background px-[0.5ch] align-middle leading-normal text-foreground outline-none placeholder:text-muted-foreground/60 focus:border-primary",
                          ok ? "border-emerald-500 bg-emerald-50" : bad ? "border-destructive bg-red-50" : "border-input border-dashed",
                        )}
                        data-testid="code-blank"
                        data-state={ok ? "ok" : bad ? "wrong" : undefined}
                      />
                      {highlight(b.after)}
                    </>
                  ) : highlight(raw)}
                </span>
                {ok && <CheckCircle2 className="ml-3 size-4 shrink-0 text-emerald-600" aria-label="맞음" />}
              </li>
            );
          })}
        </ol>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        {!readOnly && !done && (
          <Button onClick={check} disabled={!canCheck} data-testid="code-blanks-check">
            <ListChecks className="size-4" />확인
          </Button>
        )}
        <span className="text-sm text-muted-foreground">맞춤 {solved} / {blanks.length}</span>
        {done && <span className="flex items-center gap-1 text-sm text-primary" role="status"><CheckCircle2 className="size-4" />빈칸을 모두 맞혔어요</span>}
        {!done && wrong.length > 0 && (
          <span className="flex items-center gap-1 text-sm text-destructive" role="status">
            <XCircle className="size-4" />빨간 칸을 다시 생각해 보세요. 줄 끝 # 뒤의 말이 힌트예요
          </span>
        )}
      </div>
    </div>
  );
}
