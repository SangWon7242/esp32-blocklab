import { describe, expect, it } from "vitest";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseChapter } from "../../content";
import { allSteps } from "../../gating";
import { judge } from "../../judge";
import { behaviorFor } from "./index";
import { sparkline } from "./ch50";
import { device, run, simFor } from "../testing";

describe("F23 교실 쾌적 지킴이 2", () => {
  it("동작이 등록되어 있다", () => {
    expect(behaviorFor("50-climate-keeper")).toBeTypeOf("function");
  });

  it("그래프 글자: 10도 = ▁, 40도 = █, 범위 밖은 끝에 붙는다", () => {
    expect(sparkline([10, 25, 40, 5, 50])).toBe("▁▅█▁█");
  });

  for (const board of ["plus", "devkit", "expansion"] as const) {
    it(`${board}: 2초마다 기록 · 최근 10개 · 28도부터 팬 · 폰에 막대`, () => {
      const sim = simFor("50-climate-keeper", board);
      expect(device(sim, "dht").pin).toBe(4);
      const f = device(sim, "fan");
      expect([f.inP, f.inM]).toEqual([13, 12]);
      sim.inputs.temp = 24;
      run(sim, 3.5);
      expect(sim.outputs.serial).toContain("192.168.0.50");
      expect(sim.outputs.phone?.title).toBe("교실 쾌적 지킴이");
      expect(sim.outputs.oled?.[0]).toBe("T:24 MAX:24");
      expect(sim.outputs.phone?.lines[0]).toBe("24C ##############");
      expect(sim.outputs.pins[13] ?? 0).toBe(0);
      sim.inputs.temp = 30;
      run(sim, 2.2);
      expect(sim.outputs.oled?.[0]).toBe("T:30 MAX:30");
      expect(sim.outputs.pins[13]).toBe(1);
      sim.inputs.temp = 26;
      run(sim, 2.2);
      expect(sim.outputs.oled?.[0]).toBe("T:26 MAX:30");
      expect(sim.outputs.pins[13]).toBe(0);
      run(sim, 30);
      expect(sim.outputs.phone?.lines).toHaveLength(10);
      expect(sim.outputs.oled?.[0]).toBe("T:26 MAX:26");
    });
  }
});

/* 채점 규칙 되돌이 시험용: 챕터를 읽어 단계 하나를 꺼낸다 */
const CHAPTERS = join(import.meta.dirname, "../../../../content/chapters");
function loadStep(id: string, stepId: string) {
  const dir = join(CHAPTERS, id);
  const files: Record<string, string> = {};
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".py"))) files[f] = readFileSync(join(dir, f), "utf8");
  const img = join(dir, "images");
  const images = existsSync(img) ? readdirSync(img).filter((f) => f.endsWith(".svg")).map((f) => `images/${f}`) : [];
  const ch = parseChapter(readFileSync(join(dir, "chapter.yaml"), "utf8"), files, id, images);
  const step = allSteps(ch).find((s) => s.id === stepId);
  if (!step) throw new Error(`${id}: ${stepId} 없음`);
  return { step, files };
}

describe("F23 교실 쾌적 지킴이 2 — 디버깅 채점 규칙", () => {
  it("증상 2(팬이 안 멈춤): 기준 · 세기 숫자를 바꾼 정답(DevKit 700, 지금 온도 + 1)도 통과한다", () => {
    const { step, files } = loadStep("50-climate-keeper", "debug");
    if (step.type !== "debug") throw new Error("debug 아님");
    const s = step.symptoms[1];
    const answer = s.answer?.code ?? "";
    expect(answer).toContain("if t >= 28:");
    const changed = answer.replace("if t >= 28:", "if t >= 25:").replaceAll("forward(1023)", "forward(700)");
    expect(judge([...step.rules, ...s.rules], { code: changed }, files)).toEqual({ pass: true, failures: [] });
    expect(judge(s.rules, { code: s.code.replace("if t >= 28:", "if t >= 25:") }, files).pass).toBe(false);
  });
});
