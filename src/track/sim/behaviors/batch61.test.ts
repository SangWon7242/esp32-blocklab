import { describe, expect, it } from "vitest";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseChapter } from "../../content";
import { allSteps } from "../../gating";
import { judge } from "../../judge";
import { behaviorFor } from "./index";
import { device, run, simFor } from "../testing";

describe("F24 택배함 알리미", () => {
  it("동작이 등록되어 있다", () => {
    expect(behaviorFor("61-parcel-box")).toBeTypeOf("function");
  });
  for (const board of ["plus", "devkit", "expansion"] as const) {
    it(`${board}: 택배 감지 → 색 · 폰, 열기 → 3초 뒤 잠금, OPEN 페이지는 다시 열지 않음`, () => {
      const sim = simFor("61-parcel-box", board);
      const eye = device(sim, "obstacle");
      expect(eye.pin).toBe(17);
      expect(device(sim, "servo").pin).toBe(4);
      const rgb = device(sim, "rgb");
      expect([rgb.r, rgb.g, rgb.b]).toEqual([27, 25, 26]);

      run(sim, 1.5);
      expect(sim.outputs.servo[4]).toBe(0);
      expect(sim.outputs.phone?.lines).toEqual(["비어 있음"]);
      expect(sim.outputs.pins[25]).toBeCloseTo(1000 / 1023);
      expect(sim.outputs.pins[26] ?? 0).toBe(0);

      sim.inputs.obstacle[eye.part] = true;
      run(sim, 2.5);
      expect(sim.outputs.phone?.lines).toEqual(["택배 도착"]);
      expect(sim.outputs.pins[26]).toBeCloseTo(1000 / 1023);
      expect(sim.outputs.pins[25]).toBe(0);

      sim.inputs.web.push("/cmd?open=yes");
      run(sim, 0.5);
      expect(sim.outputs.servo[4]).toBe(90);
      expect(sim.outputs.phone?.lines).toEqual(["OPEN"]);
      run(sim, 3);
      expect(sim.outputs.servo[4]).toBe(0);
      // 새로고침 0: 그대로 두어도 다시 열리지 않는다
      run(sim, 5);
      expect(sim.outputs.servo[4]).toBe(0);
      expect(sim.outputs.phone?.lines).toEqual(["OPEN"]);

      sim.inputs.obstacle[eye.part] = false;
      sim.inputs.web.push("/cmd?home=1");
      run(sim, 0.5);
      expect(sim.outputs.phone?.lines).toEqual(["비어 있음"]);
      expect(sim.outputs.phone?.buttons.map((x) => x.path)).toEqual(["/cmd?open=yes"]);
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

describe("F24 택배함 알리미 — 미션 채점 규칙", () => {
  it("(8) 색 알림은 set_color 를 두 번 불러야 한다: 함수 정의(def set_color)는 세지 않는다", () => {
    const { step, files } = loadStep("61-parcel-box", "mission");
    if (step.type !== "mission") throw new Error("mission 아님");
    for (const f of ["mission_parcel.py", "mission_easy.py"]) expect(judge(step.rules, { code: files[f] }, files).pass, f).toBe(true);
    // 색 부르기가 한 번뿐인데, 그 줄이 def set_color 보다 위(도우미 함수 안)에 있으면 예전 규칙은 def 줄을 두 번째로 셌다
    const wrong = files["mission_easy.py"]
      .replace("def set_color(r, g, b):", "def show_parcel():\n    set_color(0, 0, 100)\n\n\ndef set_color(r, g, b):")
      .replace("        set_color(0, 0, 100)  # 파랑: 택배가 들어 있어요\n", "        show_parcel()\n")
      .replace("        set_color(0, 100, 0)  # 초록: 비어 있어요\n", "");
    expect(wrong.match(/^ +set_color\(/gm)).toHaveLength(1);
    const r = judge(step.rules, { code: wrong }, files);
    expect(r.failures.filter((f) => f.startsWith("(8)"))).toHaveLength(1);
  });
});
