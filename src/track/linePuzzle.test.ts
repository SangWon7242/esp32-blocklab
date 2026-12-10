import { describe, expect, it } from "vitest";
import { loadChapters } from "./content";
import { allSteps } from "./gating";
import { checkPuzzle, puzzleProblems, puzzleSlots, remainingCards, shuffledCards, uncoveredLines, usesPuzzle } from "./linePuzzle";
import type { StepOf } from "./schema";

const cards = [
  { from: 1, text: "가져와요", given: true },
  { from: 3, text: "준비해요" },
  { from: 4, to: 5, text: "켜요" },
  { from: 6, text: "기다려요" },
];
const code = "import time\n\nled = 1\nif x:\n    led = 2\ntime.sleep(1)";

describe("설명 조각 퍼즐", () => {
  it("칸은 줄 순서대로, to 가 없으면 한 줄", () => {
    expect(puzzleSlots(cards).map((s) => [s.from, s.to])).toEqual([[1, 1], [3, 3], [4, 5], [6, 6]]);
    expect(puzzleProblems(cards, code)).toEqual([]);
  });

  it("겹치는 칸 · 빈 줄에서 시작하는 칸 · 코드 밖 줄을 잡는다", () => {
    expect(puzzleProblems([...cards, { from: 5, text: "겹침" }], code).some((p) => p.includes("겹쳐요"))).toBe(true);
    expect(puzzleProblems([{ from: 2, text: "빈 줄" }, { from: 3, text: "a" }], code).some((p) => p.includes("빈 줄"))).toBe(true);
    expect(puzzleProblems([{ from: 3, to: 9, text: "길다" }, { from: 1, text: "a" }], code).some((p) => p.includes("6줄"))).toBe(true);
  });

  it("꾸러미는 보기를 빼고, 정답 순서와 다르게 섞이며, 같은 seed 면 같은 순서", () => {
    const slots = puzzleSlots(cards);
    const a = shuffledCards(slots, "17/reflect");
    expect([...a].sort()).toEqual(["기다려요", "준비해요", "켜요"].sort());
    expect(a).not.toEqual(["준비해요", "켜요", "기다려요"]);
    expect(shuffledCards(slots, "17/reflect")).toEqual(a);
  });

  it("확인: 맞은 조각은 고정, 틀린 조각은 꾸러미로", () => {
    const slots = puzzleSlots(cards);
    const placed = { 3: "준비해요", 4: "기다려요" };
    const r = checkPuzzle(slots, placed, []);
    expect(r.checked).toEqual([3]);
    expect(r.wrong).toEqual([4]);
    expect(r.lines).toEqual({ 3: "준비해요" });
    expect(remainingCards(shuffledCards(slots, "s"), r.lines).sort()).toEqual(["기다려요", "켜요"].sort());
  });
});

describe("챕터의 설명 조각 (reflect.lineCards)", () => {
  const reflects = loadChapters().flatMap((c) => allSteps(c).filter((s): s is StepOf<"reflect"> => s.type === "reflect" && !!s.lineCards).map((s) => ({ c, s })));

  it("모든 챕터 성찰에 설명 조각 퍼즐이 있다", () => {
    const missing = loadChapters().filter((c) => allSteps(c).some((s) => s.type === "reflect" && !s.lineCards)).map((c) => c.id);
    expect(missing).toEqual([]);
  });

  it.each(reflects.map(({ c, s }) => [c.id, c, s] as const))("%s: 칸이 코드 줄과 맞고 겹치지 않고, 코드 줄을 모두 덮는다", (_, c, s) => {
    const code = c.files[s.lineExplain];
    expect(puzzleProblems(s.lineCards!, code)).toEqual([]);
    expect(uncoveredLines(s.lineCards!, code)).toEqual([]);
    const solve = s.lineCards!.filter((card) => !card.given).length;
    expect(solve, "맞출 조각 수").toBeGreaterThanOrEqual(5);
    expect(solve, "맞출 조각 수").toBeLessThanOrEqual(14);
  });
});

describe("usesPuzzle: 예전에 직접 쓴 기록은 쓰기 칸으로", () => {
  const cards = [{ from: 1, text: "가" }, { from: 2, text: "나" }];
  it("조각이 없으면 쓰기 칸", () => expect(usesPuzzle(undefined, {})).toBe(false));
  it("기록이 없거나 조각 글만 있으면 퍼즐", () => {
    expect(usesPuzzle(cards, undefined)).toBe(true);
    expect(usesPuzzle(cards, { 1: "가", 2: "" })).toBe(true);
  });
  it("조각에 없는 글을 직접 썼으면 쓰기 칸", () => expect(usesPuzzle(cards, { 1: "핀을 가져온다" })).toBe(false));
});
