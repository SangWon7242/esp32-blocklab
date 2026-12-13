import { describe, expect, it } from "vitest";
import { loadChapters } from "./content";
import { allSteps } from "./gating";
import { blankCorrect, blankShape, blankSpan, checkCodeBlanks, codeBlankAnswers, codeBlankPieces, codeBlanks, MAX_BLANKS, wroteOwnLines } from "./codeBlanks";

const BREATH = `from machine import Pin, PWM
import time

pwm = PWM(Pin(26))  # IO26을 PWM으로
pwm.freq(10000)

while True:
    for i in range(1023):  # 0 → 1022 까지 커지며
        pwm.duty(i)  # 점점 밝아짐
        time.sleep_ms(1)  # 1밀리초 기다리기
    for i in range(1023):
        pwm.duty(1023 - i)  # 1023 → 1 까지 작아지며 어두워짐
        time.sleep_ms(1)
`;

const span = (raw: string) => {
  const s = blankSpan(raw);
  return s && raw.slice(s[0], s[1]);
};

describe("blankSpan", () => {
  it("가장 안쪽의 비어 있지 않은 괄호, 없으면 조건 · 오른쪽 값", () => {
    expect(span("pwm = PWM(Pin(26))  # IO26")).toBe("26");
    expect(span("for i in range(1023):")).toBe("1023");
    expect(span("        pwm.duty(1023 - i)")).toBe("1023 - i");
    expect(span("    value = light.read()")).toBe("light.read()");
    expect(span("    if value > 2500:")).toBe("value > 2500");
    expect(span("    sum += i")).toBe("i");
    expect(span("for p in pins:")).toBe("pins");
    expect(span('print("a(b")')).toBe('"a(b"');
  });
  it("import · 주석 · while True · else 는 비우지 않는다", () => {
    for (const raw of ["import time", "from machine import Pin", "# 주석", "", "while True:", "    else:"]) expect(blankSpan(raw)).toBeNull();
  });
});

describe("codeBlanks", () => {
  it("숨쉬는 LED: 같은 답은 한 번만, 고르게, 주석은 빈칸 뒤에 남는다", () => {
    const b = codeBlanks(BREATH);
    expect(b.map((x) => [x.line, x.answer])).toEqual([[5, "10000"], [9, "i"], [12, "1023 - i"]]);
    expect(b[2]).toMatchObject({ before: "        pwm.duty(", after: ")  # 1023 → 1 까지 작아지며 어두워짐" });
  });

  it("모든 챕터: 성찰 코드마다 빈칸 2개 이상 MAX 이하, 빈칸을 되채우면 원래 줄", () => {
    for (const ch of loadChapters()) {
      const r = allSteps(ch).find((s) => s.type === "reflect");
      if (r?.type !== "reflect") continue;
      const code = ch.files[r.lineExplain] ?? "";
      const b = codeBlanks(code);
      expect(b.length, ch.id).toBeGreaterThanOrEqual(2);
      expect(b.length, ch.id).toBeLessThanOrEqual(MAX_BLANKS);
      const lines = code.split("\n");
      for (const x of b) expect(x.before + x.answer + x.after, `${ch.id}:${x.line}`).toBe(lines[x.line - 1]);
    }
  });

  it("채점: 띄어쓰기 · 따옴표 종류는 보지 않는다", () => {
    expect(blankShape(" 1023-i ")).toBe(blankShape("1023 - i"));
    expect(blankShape("'OK'")).toBe(blankShape('“OK”'));
    expect(blankShape("not x")).not.toBe(blankShape("notx"));
    expect(checkCodeBlanks([{ line: 1, before: "", answer: "not x", after: "" }], { 1: "notx" }, [])).toEqual({ checked: [], wrong: [1] });
    expect(blankShape('"A B"')).not.toBe(blankShape('"AB"'));
    const [first] = codeBlanks(BREATH);
    expect(blankCorrect(first, "10000")).toBe(true);
    expect(blankCorrect(first, "1000")).toBe(false);
    expect(blankCorrect(first, " ")).toBe(false);
  });

  it("확인: 맞은 칸은 checked 에, 틀린 칸은 wrong 으로. 빈 칸은 건너뛴다", () => {
    const b = codeBlanks(BREATH);
    const r = checkCodeBlanks(b, { 5: "10000", 9: "j" }, []);
    expect(r).toEqual({ checked: [5], wrong: [9] });
    expect(codeBlankAnswers(BREATH, { 5: "10000", 9: "j" }, r.checked)).toEqual([
      { line: 5, prompt: "5번 줄 빈칸 pwm.freq(____)", answer: "10000", ok: true },
      { line: 9, prompt: "9번 줄 빈칸 pwm.duty(____)  # 점점 밝아짐", answer: "j", ok: false },
    ]);
  });

  it("예전에 직접 쓴 줄 설명이 있으면 쓰기 칸을 그대로", () => {
    expect(wroteOwnLines([{ text: "조각" }], { 1: "조각" })).toBe(false);
    expect(wroteOwnLines([{ text: "조각" }], { 1: "내가 쓴 설명" })).toBe(true);
    expect(wroteOwnLines(undefined, undefined)).toBe(false);
  });
});

describe("codeBlankPieces", () => {
  it("빈칸 답을 겹치지 않게 모두 담고, 코드마다 늘 같은 순서로 섞는다 (정답 순서 그대로는 아니다)", () => {
    let seen = 0;
    for (const chapter of loadChapters()) {
      const reflect = allSteps(chapter).find((s) => s.type === "reflect");
      if (reflect?.type !== "reflect") continue;
      const code = chapter.files[reflect.lineExplain] ?? "";
      const blanks = codeBlanks(code);
      const pieces = codeBlankPieces(blanks, code);
      expect([...pieces].sort(), chapter.id).toEqual(blanks.map((b) => b.answer).sort());
      expect(new Set(pieces).size, chapter.id).toBe(pieces.length);
      expect(codeBlankPieces(blanks, code)).toEqual(pieces);
      if (pieces.length > 1) expect(pieces, chapter.id).not.toEqual(blanks.map((b) => b.answer));
      seen++;
    }
    expect(seen).toBeGreaterThan(40);
  });
});
