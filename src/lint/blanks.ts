import { stripComment } from "@/parser/normalize";
import type { Issue } from "./types";

/*
 * 빈칸(____) 찾기 (「코드로 다시 쓰기」 빈칸 단계, src/track/rewrite.ts).
 * 빈칸이 남은 코드는 파이썬으로는 틀린 글일 때가 많다(빈칸이 for · if 줄이면 다음 줄 들여쓰기가 오류).
 * 학생에게는 문법 오류 대신 "빈칸을 채워 보세요" 를 보여 준다.
 */

export const BLANK = "____";
/** 코드 부분(주석 앞)에 낱말처럼 따로 선 ____ (밑줄 넷 이상, 앞뒤에 글자 · 숫자 · 밑줄이 붙지 않은 것) */
const BLANK_RE = /(?<![\w])_{4,}(?![\w])/;

/** 아직 빈칸이 있는 줄 번호 (1부터) */
export function blankLines(code: string): number[] {
  const out: number[] = [];
  code.split("\n").forEach((raw, i) => {
    if (BLANK_RE.test(stripComment(raw))) out.push(i + 1);
  });
  return out;
}

/** 빈칸이 남았다는 안내 (문법 오류 대신) */
export const blankMessage = (count: number) => `빈칸(${BLANK})이 ${count}개 남았어요. 보기에서 알맞은 코드 조각을 골라 채워 보세요.`;

/** 문제 패널에 보일 빈칸 안내 하나 (첫 빈칸 줄) */
export function blankIssue(lines: readonly number[]): Issue {
  return { id: "blank", level: "info", line: lines[0], ko: blankMessage(lines.length), en: `Fill in the blanks (${BLANK}): ${lines.length} left` };
}
