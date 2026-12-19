import { describe, expect, it } from "vitest";

import { LIVE_OUTPUT_MAX, sameTarget, tailOutput } from "./live";

describe("실시간 함께 보기 — 도우미", () => {
  it("명령은 챕터 · 단계 · 번호가 모두 같을 때만 지금 편집기 것이다", () => {
    const here = { chapterId: "01-led", stepId: "debug", slot: 1 };
    expect(sameTarget(here, { ...here })).toBe(true);
    expect(sameTarget(here, { ...here, slot: 0 })).toBe(false);
    expect(sameTarget(here, { ...here, stepId: "bughunt" })).toBe(false);
    expect(sameTarget(here, { ...here, chapterId: "02-blink" })).toBe(false);
  });

  it("보드 출력은 뒤쪽만 보낸다", () => {
    expect(tailOutput("abc")).toBe("abc");
    const long = "x".repeat(LIVE_OUTPUT_MAX) + "END";
    expect(tailOutput(long)).toHaveLength(LIVE_OUTPUT_MAX);
    expect(tailOutput(long).endsWith("END")).toBe(true);
  });
});
