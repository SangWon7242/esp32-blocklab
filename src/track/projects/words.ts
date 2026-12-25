/*
 * 우리말 조사 붙이기 (자율 프로젝트의 글은 부품 이름을 끼워 짓는다).
 * 받침은 마지막 한글 글자로 본다. 괄호 설명은 빼고 본다 — 「손잡이(가변저항)」 은 「손잡이」.
 * 영어 · 숫자로 끝나는 이름(LED · OLED)은 읽는 소리로 보고, 이름과 조사 사이를 띄운다 (수업 글의 「LED 를」 처럼).
 */

type Pair = "이/가" | "을/를" | "은/는" | "과/와" | "으로/로";

/** 받침과 상관없는 조사(의 · 도 …)를 띄어쓰기 규칙만 맞춰 붙인다: attach("LED", "의") → "LED 의" */
export const attach = (word: string, tail: string): string => `${word}${closed(word).latin || /\)\s*$/.test(word) ? " " : ""}${tail}`;

/** 영어 글자 이름에 받침이 있는 글자 (엘 · 엠 · 엔 · 알) */
const CLOSED_LETTERS = /[lmnr]$/i;

function closed(word: string): { batchim: boolean; rieul: boolean; latin: boolean } {
  const core = word.replace(/\([^)]*\)\s*$/, "").trim();
  const last = core.charCodeAt(core.length - 1);
  if (last >= 0xac00 && last <= 0xd7a3) {
    const jong = (last - 0xac00) % 28;
    return { batchim: jong !== 0, rieul: jong === 8, latin: false };
  }
  // 숫자는 읽는 소리로: 1(일) · 7(칠) · 8(팔) 은 ㄹ 받침, 3(삼) · 6(육) · 0(십 · 백 · 천) 은 받침, 2 · 4 · 5 · 9 는 받침 없음
  const digit = /\d$/.exec(core)?.[0];
  if (digit) return { batchim: "013678".includes(digit), rieul: "178".includes(digit), latin: false };
  return { batchim: CLOSED_LETTERS.test(core), rieul: /[lr]$/i.test(core), latin: true };
}

/** 이름 + 조사: josa("서보 모터", "을/를") → "서보 모터를" */
export function josa(word: string, pair: Pair): string {
  const [a, b] = pair.split("/") as [string, string];
  const c = closed(word);
  const pick = pair === "으로/로" ? (c.batchim && !c.rieul ? a : b) : c.batchim ? a : b;
  return `${word}${c.latin || /\)\s*$/.test(word) ? " " : ""}${pick}`;
}

/** 조사만: `「${title}」${particle(title, "을/를")}` 처럼 이름 뒤에 다른 글자가 올 때 */
export function particle(word: string, pair: Pair): string {
  const [a, b] = pair.split("/") as [string, string];
  const c = closed(word);
  return pair === "으로/로" ? (c.batchim && !c.rieul ? a : b) : c.batchim ? a : b;
}

/** 이름 둘을 「과/와」 로 잇기 (하나면 그대로) */
export const both = (names: readonly string[]): string => (names.length === 2 ? `${josa(names[0], "과/와")} ${names[1]}` : names[0]);
