/*
 * 문법 오류를 어느 줄로 알려 줄지. 파서는 괄호를 닫지 않으면 다음 줄(빈 줄 · 파일 끝)을 오류로 짚어서,
 * 학생은 아무것도 없는 줄을 들여다보게 된다. 닫히지 않은 괄호가 있으면 그 괄호를 연 줄을,
 * 아니면 오류 자리가 빈 줄일 때 그 위의 글이 있는 줄을 알려 준다.
 */

export const SYNTAX_MESSAGE = "문법 오류가 있어요. 이 줄을 다시 읽어 보세요.";

const PAIRS: Record<string, string> = { "(": ")", "[": "]", "{": "}" };
const CLOSERS = new Set(Object.values(PAIRS));

/** 닫히지 않은 첫 괄호 (문자열 · 주석 안은 보지 않는다). 짝이 어긋난 닫는 괄호가 먼저 나오면 null */
export function unclosedBracket(code: string): { at: number; ch: string } | null {
  const stack: { at: number; ch: string }[] = [];
  let i = 0;
  while (i < code.length) {
    const c = code[i];
    if (c === "#") {
      while (i < code.length && code[i] !== "\n") i++;
      continue;
    }
    if (c === '"' || c === "'") {
      const q = code.startsWith(c.repeat(3), i) ? c.repeat(3) : c;
      i += q.length;
      while (i < code.length && !code.startsWith(q, i)) {
        if (q.length === 1 && code[i] === "\n") break;
        i += code[i] === "\\" ? 2 : 1;
      }
      i += q.length;
      continue;
    }
    if (c in PAIRS) stack.push({ at: i, ch: c });
    else if (CLOSERS.has(c)) {
      if (!stack.length || PAIRS[stack[stack.length - 1].ch] !== c) return null;
      stack.pop();
    }
    i++;
  }
  return stack[0] ?? null;
}

const lineAt = (code: string, pos: number) => code.slice(0, pos).split("\n").length;

/** 파서가 오류를 본 자리(errorAt)로 학생에게 알려 줄 줄과 말 */
export function syntaxErrorInfo(code: string, errorAt: number): { line: number; message: string } {
  const open = unclosedBracket(code);
  if (open) return { line: lineAt(code, open.at), message: `여는 괄호 「${open.ch}」의 짝 「${PAIRS[open.ch]}」가 없어요.` };
  const lines = code.split("\n");
  let line = lineAt(code, errorAt);
  while (line > 1 && !(lines[line - 1] ?? "").trim()) line--;
  return { line, message: SYNTAX_MESSAGE };
}
