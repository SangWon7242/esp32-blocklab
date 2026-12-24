import { cn } from "@/lib/utils";

/*
 * 빈칸 모양 하나: 성찰(CodeBlanks.tsx)과 「코드로 다시 쓰기」 편집기(blankSlots.ts)가 같이 쓴다.
 * 빈 칸은 점선, 쓴 칸은 실선 + 코드 색. 글자는 뒤의 거울 글이 그리고 진짜 입력 칸은 투명하게 위에 얹는다.
 */

const KEYWORDS = new Set([
  "from", "import", "as", "def", "return", "if", "elif", "else", "while", "for", "in", "not", "and", "or", "is",
  "break", "continue", "pass", "global", "try", "except", "finally", "with", "lambda",
]);
const CONSTANTS = new Set(["True", "False", "None"]);
const TOKEN = /(#.*$)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(\b\d+(?:\.\d+)?\b|\b0x[0-9a-fA-F]+\b)|([A-Za-z_]\w*)(?=\s*\()|([A-Za-z_]\w*)/g;

export type CodeToken = { text: string; className?: string };

/** 코드 편집기(CodeMirror 기본 색)와 같은 색으로 한 조각을 나눈다 (주석 · 글 · 숫자 · 낱말) */
export function codeTokens(text: string): CodeToken[] {
  const out: CodeToken[] = [];
  let last = 0;
  for (const m of text.matchAll(TOKEN)) {
    const i = m.index;
    if (i > last) out.push({ text: text.slice(last, i) });
    const [all, comment, str, num, , word] = m;
    const className = comment ? "text-[#940]"
      : str ? "text-[#a11]"
        : num ? "text-[#164]"
          : word && KEYWORDS.has(word) ? "text-[#708]"
            : word && CONSTANTS.has(word) ? "text-[#219]" : undefined;
    out.push({ text: all, className });
    last = i + all.length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}

export function blankBoxClass({ filled, ok, bad, locked }: { filled: boolean; ok?: boolean; bad?: boolean; locked?: boolean }): string {
  return cn(
    "relative mx-0.5 inline-block rounded-md border-2 bg-background pl-[0.5ch] pr-[1ch] text-left align-middle leading-normal whitespace-pre transition-colors",
    ok ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40"
      : bad ? "border-destructive bg-red-50 dark:bg-red-950/40"
        : filled ? "border-foreground/30 hover:border-primary"
          : "border-dashed border-muted-foreground/40 hover:border-primary",
    !locked && "cursor-text focus-within:border-solid focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/30",
  );
}

export const blankInputClass = (locked: boolean) => cn(
  "absolute inset-0 size-full bg-transparent pl-[0.5ch] pr-0 text-transparent caret-foreground outline-none selection:bg-primary/25 [font:inherit] [letter-spacing:inherit]",
  locked && "cursor-default",
);
