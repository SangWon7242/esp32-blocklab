import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { contentFile } from "./files";

describe("contentFile", () => {
  it("챕터 id/파일 이름으로 콘텐츠 .py 글을 준다", () => {
    const want = readFileSync("content/chapters/10-auto-door/step1_distance.py", "utf8");
    expect(contentFile("10-auto-door/step1_distance.py")).toBe(want);
  });
  it("자율 프로젝트(mix-…)는 그 자리에서 지은 챕터의 파일을 준다", () => {
    const code = contentFile("mix-ultrasonic-led-servo/project.py");
    expect(code).toContain("while True");
    expect(contentFile("mix-ultrasonic-led-servo/make.py")).toBeTruthy();
    expect(contentFile("mix-ultrasonic-led-servo/nope.py")).toBeUndefined();
    expect(contentFile("mix-nope/project.py")).toBeUndefined();
  });
  it("모르는 이름·이상한 모양이면 undefined", () => {
    expect(contentFile("10-auto-door/nope.py")).toBeUndefined();
    expect(contentFile("../etc/passwd")).toBeUndefined();
    expect(contentFile(null)).toBeUndefined();
    expect(contentFile("10-auto-door/chapter.yaml")).toBeUndefined();
  });
});
