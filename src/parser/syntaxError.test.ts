import { describe, expect, it } from "vitest";
import { codeToBlocks } from "./index";
import { SYNTAX_MESSAGE, syntaxErrorInfo, unclosedBracket } from "./syntaxError";

describe("syntaxErrorInfo", () => {
  it("괄호를 닫지 않으면 그 괄호를 연 줄을 짚는다 (다음 빈 줄이 아니라)", () => {
    const code = "from machine import Pin\nled = Pin(26, Pin.OUT)\nled.value(0\n";
    const r = codeToBlocks(code);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toEqual({ line: 3, message: "여는 괄호 「(」의 짝 「)」가 없어요." });
  });

  it("문자열 · 주석 안의 괄호는 세지 않는다", () => {
    expect(unclosedBracket('print("(")  # (\n')).toBeNull();
    expect(unclosedBracket("a = [1, (2)\n")).toEqual({ at: 4, ch: "[" });
  });

  it("괄호가 맞는데 오류 자리가 빈 줄이면 위의 글이 있는 줄", () => {
    const code = "x = 1\nif x\n\n";
    expect(syntaxErrorInfo(code, code.length)).toEqual({ line: 2, message: SYNTAX_MESSAGE });
  });
});
