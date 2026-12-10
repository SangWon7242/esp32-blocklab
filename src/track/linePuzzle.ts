import type { StepOf } from "./schema";

/*
 * 성찰 「한 줄씩 내 말로」의 설명 조각 퍼즐 (reflect.lineCards). 직접 쓰기가 어려운 학생을 위해
 * 줄(또는 몇 줄 묶음)마다 알맞은 설명 조각을 끌어다 놓고 **확인**한다. 맞은 조각은 고정, 틀린 조각은 꾸러미로 돌아간다.
 * 놓은 조각 글은 ReflectInput.lines[묶음 첫 줄] 에 두어 교사 열람 · 스냅숏 · AI 점검이 예전처럼 읽는다.
 */

export type LineCard = NonNullable<StepOf<"reflect">["lineCards"]>[number];
/** 퍼즐 칸 하나: 코드 from~to 줄과 그 정답 조각 */
export type PuzzleSlot = { from: number; to: number; text: string; given: boolean };

export function puzzleSlots(cards: readonly LineCard[]): PuzzleSlot[] {
  return [...cards]
    .map((c) => ({ from: c.from, to: c.to ?? c.from, text: c.text, given: c.given === true }))
    .sort((a, b) => a.from - b.from);
}

/** 퍼즐 칸 검사: 줄 범위가 코드 안이고(빈 줄 · 주석만 있는 줄로 시작하지 않고) 서로 겹치지 않는지. 문제 문장들 (없으면 빈 배열) */
export function puzzleProblems(cards: readonly LineCard[], code: string): string[] {
  const lines = code.replace(/\n$/, "").split("\n");
  const out: string[] = [];
  const slots = puzzleSlots(cards);
  slots.forEach((s, i) => {
    if (s.to < s.from) out.push(`${s.from}~${s.to}: 끝 줄이 첫 줄보다 앞이에요`);
    if (s.to > lines.length) out.push(`${s.from}~${s.to}: 코드는 ${lines.length}줄이에요`);
    const first = lines[s.from - 1]?.trim() ?? "";
    if (!first || first.startsWith("#")) out.push(`${s.from}: 빈 줄이나 주석 줄에서 시작해요`);
    const prev = slots[i - 1];
    if (prev && prev.to >= s.from) out.push(`${prev.from}~${prev.to} 와 ${s.from}~${s.to} 가 겹쳐요`);
  });
  if (!slots.some((s) => !s.given)) out.push("맞출 조각이 하나도 없어요 (모두 given)");
  return out;
}

/** 어느 칸에도 들지 않은 코드 줄 (빈 줄 · 주석만 있는 줄은 빼고). 퍼즐은 칸만 그리므로 빠진 줄은 화면에 안 보인다 */
export function uncoveredLines(cards: readonly LineCard[], code: string): number[] {
  const slots = puzzleSlots(cards);
  return code
    .replace(/\n$/, "")
    .split("\n")
    .flatMap((line, i) => {
      const t = line.trim();
      const n = i + 1;
      return !t || t.startsWith("#") || slots.some((s) => s.from <= n && n <= s.to) ? [] : [n];
    });
}

/**
 * 퍼즐을 쓸지: 조각이 있고, 퍼즐이 생기기 전에 직접 써 둔 줄 설명(조각 글이 아닌 글)이 없을 때.
 * 이미 직접 쓴 학생은 예전 쓰기 칸을 그대로 보여 줘 쓴 글을 잃지 않게 한다.
 */
export function usesPuzzle(cards: readonly LineCard[] | undefined, lines: Readonly<Record<string | number, string>> | undefined): cards is readonly LineCard[] {
  if (!cards) return false;
  const texts = new Set(cards.map((c) => c.text));
  return Object.values(lines ?? {}).every((t) => !t.trim() || texts.has(t));
}

/** 꾸러미 순서: 정답 순서와 다르게 섞는다 (seed 로 늘 같은 순서 — 다시 그려도 조각이 뛰지 않게) */
export function shuffledCards(slots: readonly PuzzleSlot[], seed: string): string[] {
  const texts = slots.filter((s) => !s.given).map((s) => s.text);
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const rand = () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
  const out = [...texts];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  // 섞었는데도 정답 순서 그대로면 한 칸 돌린다
  if (out.length > 1 && out.every((t, i) => t === texts[i])) out.push(out.shift()!);
  return out;
}

/**
 * 확인: 놓인 조각마다 맞으면 checked 에 넣고, 틀리면 놓은 자리에서 뺀다 (꾸러미로 돌아간다).
 * 돌려주는 wrong 은 방금 틀린 칸의 첫 줄 번호들 (화면이 잠깐 표시)
 */
export function checkPuzzle(slots: readonly PuzzleSlot[], placed: Readonly<Record<string, string>>, checked: readonly number[]): {
  lines: Record<string, string>;
  checked: number[];
  wrong: number[];
} {
  const lines: Record<string, string> = { ...placed };
  const ok = new Set(checked);
  const wrong: number[] = [];
  for (const s of slots) {
    if (s.given) continue;
    const got = placed[s.from];
    if (got === undefined || ok.has(s.from)) continue;
    if (got === s.text) ok.add(s.from);
    else {
      delete lines[s.from];
      wrong.push(s.from);
    }
  }
  return { lines, checked: [...ok].sort((a, b) => a - b), wrong };
}

/** 아직 놓이지 않은 조각들 (꾸러미에 남은 것) — 섞은 순서 그대로 */
export function remainingCards(order: readonly string[], placed: Readonly<Record<string, string>>): string[] {
  const used = new Set(Object.values(placed));
  return order.filter((t) => !used.has(t));
}
