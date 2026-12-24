import { beforeEach, describe, expect, it } from "vitest";
import { canPaste, forgetCopies, oneLine, rememberText } from "./ownClipboard";

describe("ownClipboard", () => {
  beforeEach(forgetCopies);

  it("코드 칸에서 복사 · 잘라낸 글만 붙여넣을 수 있다", () => {
    rememberText("beeper.freq(440)");
    expect(canPaste("beeper.freq(440)")).toBe(true);
    expect(canPaste("beeper.duty(512)")).toBe(false);
    expect(canPaste("")).toBe(false);
  });

  it("줄 끝 · 줄 바꿈 글자 차이는 같은 글로 본다 (Windows)", () => {
    rememberText("a = 1\nb = 2\n");
    expect(canPaste("a = 1\r\nb = 2")).toBe(true);
  });

  it("여러 번 복사한 것 중 앞의 것도 붙여넣을 수 있다", () => {
    rememberText("one");
    rememberText("two");
    expect(canPaste("one")).toBe(true);
  });

  it("빈 글은 기억하지 않는다", () => {
    rememberText("  \n");
    expect(canPaste("  \n")).toBe(false);
  });

  it("빈칸(한 줄)에 붙일 때는 들여쓰기 · 줄 바꿈을 없앤다", () => {
    expect(oneLine("    time.sleep(1)\n")).toBe("time.sleep(1)");
    expect(oneLine("a = 1\r\n    b = 2")).toBe("a = 1 b = 2");
    expect(oneLine("while ")).toBe("while ");
  });
});
