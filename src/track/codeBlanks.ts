import { stripComment } from "@/parser/normalize";
import { seededShuffle } from "./rewrite";

/*
 * 성찰 「한 줄씩」 코드 빈칸 (설명 조각 퍼즐을 바꾼 것). 완성 코드(reflect.lineExplain)를 편집기처럼 보여 주고,
 * 몇 줄에서 코드 일부만 빈칸으로 비우고, 빈칸 답을 섞은 보기를 보여 주고 학생이 빈칸에 직접 쓴다 (보기는 복사 · 끌기 불가). 줄 끝 주석은 힌트로 남긴다.
 *
 * 빈칸 고르기 (챕터 YAML 없이 코드에서 저절로):
 *   - 괄호 안 값: 가장 안쪽의 비어 있지 않은 괄호 (Pin(26) → 26, range(1023) → 1023, pwm.duty(1023 - i) → 1023 - i)
 *   - 괄호가 없거나 비었으면: if · elif · while 조건, for 의 in 뒤, = · += 의 오른쪽, return 뒤
 *   - import · 주석 · 빈 줄 · while True · else 는 비우지 않는다. 답이 너무 긴 줄(16자 넘음)도 둔다
 *   - ADC 설정 상수 · 16진수 주소는 비우지 않고, 같은 답(0 · 1 …)은 처음 한 번만
 *   - 비울 수 있는 줄의 절반쯤(2~MAX_BLANKS 개)을 코드 전체에 고르게 흩어
 * 답은 띄어쓰기 · 따옴표 종류를 보지 않고 견준다.
 */

export const MAX_BLANKS = 6;
const MAX_ANSWER = 16;

export type CodeBlank = {
  /** 줄 번호 (1부터) — 빈칸 id 로도 쓴다 (한 줄에 빈칸 하나) */
  line: number;
  /** 빈칸 앞 · 정답 · 빈칸 뒤 (줄 끝 주석 포함) */
  before: string;
  answer: string;
  after: string;
};

const IMPORT = /^(import|from)\s/;

/** 문자열 밖 괄호 짝: [여는 자리, 닫는 자리] 들 */
function parenPairs(code: string): [number, number][] {
  const pairs: [number, number][] = [];
  const stack: number[] = [];
  let quote: string | null = null;
  for (let i = 0; i < code.length; i++) {
    const ch = code[i];
    if (quote) {
      if (ch === "\\") i++;
      else if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") quote = ch;
    else if (ch === "(") stack.push(i);
    else if (ch === ")" && stack.length) pairs.push([stack.pop()!, i]);
  }
  return pairs;
}

/** 한 줄에서 비울 자리 [시작, 끝) (코드 부분 기준). 없으면 null */
export function blankSpan(raw: string): [number, number] | null {
  const code = stripComment(raw).replace(/\s+$/, "");
  const text = code.trim();
  if (!text || IMPORT.test(text) || /^(else|try|finally)\s*:$/.test(text) || /^while\s+True\s*:$/.test(text) || /^(pass|break|continue)$/.test(text)) return null;
  const span = (from: number, to: number): [number, number] | null => {
    while (from < to && /\s/.test(code[from])) from++;
    while (to > from && /\s/.test(code[to - 1])) to--;
    const len = to - from;
    return len > 0 && len <= MAX_ANSWER ? [from, to] : null;
  };
  // 가장 안쪽의 비어 있지 않은 괄호 (안에 비어 있지 않은 괄호가 또 있으면 그것)
  const pairs = parenPairs(code).filter(([a, b]) => code.slice(a + 1, b).trim());
  const inner = pairs.filter(([a, b]) => !pairs.some(([c, d]) => c > a && d < b));
  if (inner.length && !/^def\s/.test(text)) {
    const [a, b] = inner[inner.length - 1];
    const s = span(a + 1, b);
    if (s) return s;
  }
  const m =
    /^(\s*(?:if|elif|while)\s+)(.+?)\s*:$/.exec(code) ??
    /^(\s*for\s+.+?\s+in\s+)(.+?)\s*:$/.exec(code) ??
    /^(\s*[A-Za-z_][\w.[\]]*\s*(?:[-+*/%]|\/\/)?=\s*)(?!=)(.+)$/.exec(code) ??
    /^(\s*return\s+)(.+)$/.exec(code);
  if (m) return span(m[1].length, m[1].length + m[2].length);
  if (/^def\s/.test(text) && inner.length) {
    const [a, b] = inner[inner.length - 1];
    return span(a + 1, b);
  }
  return null;
}

/** 빈칸으로 내기 어려운 답: ADC 설정 상수 · 16진수 주소 */
const HARD = /\bADC\.|\b0x[0-9a-f]+/i;

/** 코드의 빈칸들 (줄 순서) */
export function codeBlanks(code: string): CodeBlank[] {
  const lines = code.replace(/\n+$/, "").split("\n");
  const seen = new Set<string>();
  // 비울 수 있는 줄. 같은 답(0 · 1 처럼)은 처음 한 번만
  const candidates = lines.flatMap((raw, i) => {
    const s = blankSpan(raw);
    if (!s) return [];
    const answer = raw.slice(s[0], s[1]);
    const shape = blankShape(answer);
    if (HARD.test(answer) || seen.has(shape)) return [];
    seen.add(shape);
    return [{ line: i + 1, raw, s }];
  });
  // 절반쯤(2~MAX_BLANKS 개)을 코드 전체에 고르게
  const n = candidates.length;
  const target = Math.min(n, MAX_BLANKS, Math.max(2, Math.ceil(n / 2)));
  const picked = Array.from({ length: target }, (_, k) => candidates[Math.floor(((k + 0.5) * n) / target)]);
  return picked.map(({ line, raw, s: [a, b] }) => ({ line, before: raw.slice(0, a), answer: raw.slice(a, b), after: raw.slice(b) }));
}

/** 견줄 꼴: 문자열 밖 기호 둘레 공백을 지우고 따옴표를 통일한다 */
export function blankShape(text: string): string {
  return text
    .trim().replace(/[“”]/g, '"').replace(/[‘’]/g, "'")
    .split(/("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')/)
    .map((part, i) => (i % 2 === 1 ? `"${part.slice(1, -1)}"` : part.replace(/\s+/g, " ").replace(/ ?([^\w\s]) ?/g, "$1")))
    .join("");
}

export const blankCorrect = (blank: CodeBlank, typed: string | undefined): boolean => !!typed?.trim() && blankShape(typed) === blankShape(blank.answer);

/**
 * 확인: 채운 빈칸마다 맞으면 checked 에 넣는다 (맞은 칸은 고정). 틀린 칸 줄 번호를 wrong 으로 (글은 지우지 않고 빨갛게)
 */
export function checkCodeBlanks(blanks: readonly CodeBlank[], typed: Readonly<Record<string, string>>, checked: readonly number[]): { checked: number[]; wrong: number[] } {
  const ok = new Set(checked);
  const wrong: number[] = [];
  for (const b of blanks) {
    if (ok.has(b.line) || !typed[b.line]?.trim()) continue;
    if (blankCorrect(b, typed[b.line])) ok.add(b.line);
    else wrong.push(b.line);
  }
  return { checked: [...ok].sort((a, b) => a - b), wrong };
}

/**
 * 예전 「한 줄씩 내 말로」 쓰기 칸에 직접 쓴 줄 설명(설명 조각 글이 아닌 글)이 있는지. 있으면 그 쓰기 칸을 그대로 보여 줘
 * 쓴 글을 잃지 않게 한다. 없으면 코드 빈칸 채우기
 */
export function wroteOwnLines(cards: readonly { text: string }[] | undefined, lines: Readonly<Record<string | number, string>> | undefined): boolean {
  const texts = new Set((cards ?? []).map((c) => c.text));
  return Object.values(lines ?? {}).some((t) => t.trim() && !texts.has(t));
}

/** 학생이 채운 코드 빈칸을 줄 설명 꼴로 (교사 열람 · 제출 글 답 · AI 점검이 읽는다): 줄 번호 → "빈칸에 쓴 코드: x (맞음)" */
export function codeBlankAnswers(code: string, typed: Readonly<Record<string, string>> | undefined, checked: readonly number[] | undefined): { line: number; prompt: string; answer: string; ok: boolean }[] {
  const ok = new Set(checked ?? []);
  return codeBlanks(code).flatMap((b) => {
    const got = typed?.[b.line]?.trim();
    if (!got && !ok.has(b.line)) return [];
    const done = ok.has(b.line);
    return [{ line: b.line, prompt: `${b.line}번 줄 빈칸 ${`${b.before}____${b.after}`.trim()}`, answer: done ? b.answer : got!, ok: done }];
  });
}

/** 보기로 보여 줄 코드: 빈칸 답을 코드마다 늘 같은 순서로 섞은 것 (답은 codeBlanks 가 겹치지 않게 골랐다) */
export function codeBlankPieces(blanks: readonly CodeBlank[], code: string): string[] {
  return seededShuffle(blanks.map((b) => b.answer), `reflect:${code}`);
}
