import { describe, expect, it, vi } from "vitest";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseChapter } from "../../content";
import { allSteps } from "../../gating";
import { judge } from "../../judge";
import { behaviorFor } from "./index";
import { device, run, simFor } from "../testing";

describe("F22 자동 블라인드", () => {
  it("동작이 등록되어 있다", () => {
    expect(behaviorFor("49-auto-blind")).toBeTypeOf("function");
  });
  for (const board of ["plus", "devkit", "expansion"] as const) {
    it(`${board}: 세 밝기, 누른 채 유지, 수동 조절, 자동 복귀`, () => {
      const noise = vi.spyOn(Math, "random").mockReturnValue(0.5);
      try {
        const sim = simFor("49-auto-blind", board);
        expect(device(sim, "photo").pin).toBe(34);
        expect(device(sim, "servo").pin).toBe(4);
        const button = device(sim, "button");
        const knob = device(sim, "pot");
        expect(button.pin).toBe(14);
        expect(knob.pin).toBe(35);
        for (const [light, angle] of [[0.9, 0], [0.2, 90], [0.02, 180]]) {
          sim.inputs.light = light;
          run(sim, 0.4);
          expect(sim.outputs.servo[4]).toBe(angle);
        }
        sim.inputs.pressed[button.part] = true;
        sim.inputs.knob[knob.part] = 0;
        run(sim, 0.8);
        expect(sim.outputs.servo[4]).toBe(0);
        sim.inputs.light = 0.9;
        sim.inputs.knob[knob.part] = 1;
        run(sim, 0.4);
        expect(sim.outputs.servo[4]).toBe(180);
        sim.inputs.pressed[button.part] = false;
        sim.inputs.knob[knob.part] = 0.5;
        run(sim, 0.4);
        expect(sim.outputs.servo[4]).toBe(90);
        sim.inputs.pressed[button.part] = true;
        run(sim, 0.4);
        expect(sim.outputs.servo[4]).toBe(0);
        sim.reset();
        sim.inputs.pressed[button.part] = false;
        sim.inputs.light = 0.02;
        run(sim, 0.4);
        expect(sim.outputs.servo[4]).toBe(180);
      } finally { noise.mockRestore(); }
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

describe("F22 자동 블라인드 — 미션 채점 규칙", () => {
  it("(2) 0도 갈래는 elif 안의 if 가 아니라 제 if 여야 한다: 0도에 못 가는 순서는 떨어진다", () => {
    const { step, files } = loadStep("49-auto-blind", "mission");
    if (step.type !== "mission") throw new Error("mission 아님");
    for (const f of ["mission_blind.py", "mission_easy.py"]) expect(judge(step.rules, { code: files[f] }, files).pass, f).toBe(true);
    const wrong = files["mission_blind.py"].replace(
      "        if value < 1500:\n            set_angle(servo, 0)  # 밝음: 닫기\n        elif value < 3000:\n            set_angle(servo, 90)  # 중간: 반 열기",
      "        if value < 3000:\n            set_angle(servo, 90)  # 중간: 반 열기\n        elif value < 1500:\n            set_angle(servo, 0)  # 밝음: 닫기",
    );
    expect(wrong).not.toBe(files["mission_blind.py"]);
    const r = judge(step.rules, { code: wrong }, files);
    expect(r.pass).toBe(false);
    expect(r.failures.some((f) => f.startsWith("(2)"))).toBe(true);
  });
});
