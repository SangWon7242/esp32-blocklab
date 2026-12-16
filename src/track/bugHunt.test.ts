import { describe, expect, it } from "vitest";
import { bugHuntDiff, errorMeaning, makeBugHunts } from "./bugHunt";

describe("고장 찾기", () => {
  const code = 'from machine import Pin\nled = Pin(26, Pin.OUT)\nwhile True:\n    led.value(1)\n';
  it("오류와 움직임 고장을 한 곳씩 만들고 같은 씨앗에 같은 문제를 만든다", () => {
    const problems = makeBugHunts(code, 2, "01-led");
    expect(problems).toHaveLength(2);
    expect(makeBugHunts(code, 2, "01-led")).toEqual(problems);
    expect(problems[0].error).toBeTruthy();
    expect(problems[1].error).toBeUndefined();
    expect(problems[0].line).not.toBe(problems[1].line);
    for (const p of problems) expect(bugHuntDiff(p.code, code)).not.toBeNull();
  });
  it("주석과 띄어쓰기와 따옴표는 무시하지만 숫자와 이름은 비교한다", () => {
    expect(bugHuntDiff('x = "hello" # 주석\n', "x='hello'\n")).toBeNull();
    expect(bugHuntDiff('led = Pin(25)', 'led = Pin(26)')).toBe(1);
    expect(bugHuntDiff('lde = 1', 'led = 1')).toBe(1);
  });
});

import { loadChapters } from "./content";
import { allSteps } from "./gating";
import { bugHuntCandidates } from "./bugHunt";
it("모든 챕터의 성찰 코드에 문제를 만들 수 있다", () => {
  const missing: string[] = [];
  const counts: Record<string, number> = {};
  for (const chapter of loadChapters()) {
    const reflect = allSteps(chapter).find((s) => s.type === "reflect");
    if (!reflect || reflect.type !== "reflect") continue;
    const code = chapter.files[reflect.lineExplain];
    for (const kind of new Set(bugHuntCandidates(code).map((c) => c.kind))) counts[kind] = (counts[kind] ?? 0) + 1;
    const blank = makeBugHunts(code, 1, chapter.id);
    if (blank.length !== 1) missing.push(`${chapter.id}:blank`);
    const problems = makeBugHunts(code, 2, chapter.id);
    if (problems.length !== 2) missing.push(chapter.id);
    for (const p of [...blank, ...problems]) {
      const changed = p.code.split("\n").filter((line, i) => line !== code.split("\n")[i]);
      expect(changed, chapter.id).toHaveLength(1);
      expect(bugHuntDiff(code, code)).toBeNull();
      expect(bugHuntDiff(p.code, code), chapter.id).not.toBeNull();
    }
    expect(makeBugHunts(code, 2, chapter.id)).toEqual(problems);
  }
  console.log({ counts, missing });
  expect(missing).toEqual([]);
});

import { withBugHunt, bugHuntLevelFor } from "./bugHunt";
import { withRewrite } from "./rewrite";
import { canComplete } from "./completion";
it("단계 위치와 이전 완료 기록, 완료 조건을 지킨다", () => {
  const base = loadChapters()[0];
  expect(withBugHunt(base, "off")).toBe(base);
  const chapter = withBugHunt(withRewrite(base, "direct"), "direct");
  const steps = allSteps(chapter);
  const i = steps.findIndex((s) => s.id === "bughunt");
  expect(steps[i - 1].id).toBe("rewrite");
  expect(steps[i + 1].type).toBe("reflect");
  const step = steps[i];
  if (step.type !== "bughunt") throw new Error("단계가 없어요");
  expect(canComplete(step, { found: [true, true], passed: [true, true], explanations: ["고쳤어요", ""] })).toBe(false);
  expect(canComplete(step, { found: [true, true], passed: [true, true], explanations: ["고쳤어요", "고쳤어요"] })).toBe(true);
  const reflect = steps[i + 1];
  expect(allSteps(withBugHunt(base, "blank", { [reflect.id]: { status: "done" } })).find((s) => s.id === "bughunt")?.optional).toBe(true);
  expect(bugHuntLevelFor("direct", {}, true)).toBe("off");
  expect(bugHuntLevelFor(undefined, { bughunt: { status: "open", input: { level: "direct" } } }, true)).toBe("direct");
});

it("시간 단위를 바꾸되 숫자와 주석을 보존한다", () => {
  for (const code of ["time.sleep_ms(1) # 기다리기", "time.sleep(3) # 기다리기"]) {
    const candidate = bugHuntCandidates(code).find((c) => c.kind === "sleep");
    expect(candidate?.code).toBe(code.includes("_ms") ? "time.sleep(1) # 기다리기" : "time.sleep_ms(3) # 기다리기");
  }
  expect(bugHuntCandidates("time.sleep(0.5)").some((c) => c.kind === "sleep")).toBe(false);
});

it("함수 매개변수와 키워드 인자를 이름 고장으로 바꾸지 않는다", () => {
  const code = "servo = Pin(25)\ndef set_angle(servo, angle):\n    use(scl=servo)";
  const candidates = bugHuntCandidates(code).filter((c) => c.kind === "name");
  expect(candidates.some((c) => c.line === 2)).toBe(false);
  expect(bugHuntCandidates("scl = 1\nuse(scl=2)").some((c) => c.kind === "name")).toBe(false);
});

it("이미 쓰는 핀을 피하고 들여쓰기 깊이와 같은 숫자 표기를 인정한다", () => {
  const code = "a = Pin(25)\nb = Pin(26)\nc = Pin(27)";
  const pin = bugHuntCandidates(code).find((c) => c.kind === "pin");
  expect(pin?.code).toContain("Pin(32)");
  expect(bugHuntDiff("if x:\n  y = .5\n  z = 1.0", "if x:\n    y = 0.5\n    z = 1")).toBeNull();
});

it("이름 고장은 올바른 이름 꼴만 (i2c 를 2ic 로 바꾸면 SyntaxError 라서 쓰지 않는다)", () => {
  const code = "from machine import I2C\ni2c = I2C(0)\nprint(i2c)\n";
  const names = bugHuntCandidates(code).filter((c) => c.kind === "name");
  expect(names.every((c) => !/\b2ic\b/.test(c.code))).toBe(true);
});

it("time 모듈 호출에서만 시간 단위 고장을 만든다", () => {
  expect(bugHuntCandidates("from time import sleep\nsleep(1)").some((c) => c.kind === "sleep")).toBe(false);
  expect(bugHuntCandidates("other.sleep(1)").some((c) => c.kind === "sleep")).toBe(false);
});

it("기존 들여쓰기 단계와 맞지 않는 내어쓰기는 실패한다", () => {
  expect(bugHuntDiff("if x:\n    if y:\n        a()\n  b()", "if x:\n    if y:\n        a()\n    b()" )).toBe(4);
});

describe("errorMeaning", () => {
  it("오류 글을 낱말마다 쉬운 말로 풀고 정답은 말하지 않는다", () => {
    const rows = errorMeaning("SyntaxError: invalid syntax", 16);
    expect(rows.map(([w]) => w)).toEqual(["line 16", "SyntaxError", "invalid syntax"]);
    expect(rows.join(" ")).not.toMatch(/콜론|:을/);
  });
  it("이름 오류는 모르는 이름을 짚는다", () => {
    const rows = errorMeaning("NameError: name 'ehco' isn't defined", 5);
    expect(rows[1][0]).toBe("NameError");
    expect(rows[2][1]).toContain("ehco");
  });
  it("들여쓰기 오류", () => {
    expect(errorMeaning("IndentationError: expected an indented block").map(([w]) => w)).toEqual(["IndentationError", "expected an indented block"]);
  });
});
