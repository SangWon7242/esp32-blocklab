import { describe, expect, it } from "vitest";
import { parseChapter } from "../content";
import { allSteps } from "../gating";
import { judge } from "../judge";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Scene3D } from "../wiring3d";
import { behaviorFor } from "./behaviors";
import { readDevices } from "./circuit";
import { defaultInputs, Simulator } from "./engine";
import { device, run } from "./testing";

/** 60장(S28): 두 배선도(10kΩ 풀다운 · 안쪽 풀업)를 세 보드로 읽어, 누르는 동안만 LED 가 켜지는지 */
const IMAGES = join(import.meta.dirname, "../../../content/chapters/60-pull-resistor/images");
const sim = (name: string) => {
  const scene = JSON.parse(readFileSync(join(IMAGES, `${name}.3d.json`), "utf8")) as Scene3D;
  return new Simulator(readDevices(scene), behaviorFor("60-pull-resistor"), defaultInputs());
};

describe("60장 저항은 왜 필요할까 — 3D 동작", () => {
  for (const board of ["", ".devkit", ".expansion"]) {
    it(`풀다운${board}: 버튼은 누르면 1, 누르는 동안 LED 켜짐`, () => {
      const s = sim(`wiring-pulldown${board}`);
      const btn = device(s, "button");
      expect(btn).toMatchObject({ pin: 14, activeLow: false });
      expect(device(s, "led").pin).toBe(26);
      run(s, 0.5);
      expect(s.outputs.pins[26]).toBe(0);
      s.inputs.pressed[btn.part] = true;
      run(s, 0.5);
      expect(s.outputs.pins[26]).toBe(1);
      expect(s.outputs.serial.at(-1)).toBe("1");
      s.inputs.pressed[btn.part] = false;
      run(s, 0.5);
      expect(s.outputs.pins[26]).toBe(0);
    });
    it(`풀업${board}: 버튼은 누르면 0, 누르는 동안 LED 켜짐`, () => {
      const s = sim(`wiring-pullup${board}`);
      const btn = device(s, "button");
      expect(btn).toMatchObject({ pin: 14, activeLow: true });
      run(s, 0.5);
      expect(s.outputs.pins[26]).toBe(0);
      expect(s.outputs.serial.at(-1)).toBe("1");
      s.inputs.pressed[btn.part] = true;
      run(s, 0.5);
      expect(s.outputs.pins[26]).toBe(1);
      expect(s.outputs.serial.at(-1)).toBe("0");
    });
  }
});

/* 채점 규칙 되돌이 시험용: 챕터를 읽어 단계 하나를 꺼낸다 */
const CHAPTERS = join(import.meta.dirname, "../../../content/chapters");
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

describe("60장 저항은 왜 필요할까 — 채점 규칙", () => {
  it("미션: 끄는 줄은 손을 뗀 갈래 안에 있어야 한다 (반복 밖 led.value(0) 만으로는 떨어짐)", () => {
    const { step, files } = loadStep("60-pull-resistor", "mission");
    if (step.type !== "mission") throw new Error("mission 아님");
    for (const f of ["mission_pullup_led.py", "mission_pullup_invert.py"]) expect(judge(step.rules, { code: files[f] }, files).pass, f).toBe(true);
    const answer = files["mission_pullup_led.py"];
    const flipped = answer.replace("if button.value() == 0:  # 풀업: 누르면 0\n        led.value(1)\n    else:\n        led.value(0)", "if button.value() == 1:\n        led.value(0)\n    else:\n        led.value(1)");
    expect(flipped).not.toBe(answer);
    expect(judge(step.rules, { code: flipped }, files).pass).toBe(true);
    const wrong = answer
      .replace("led = Pin(26, Pin.OUT)\n", "led = Pin(26, Pin.OUT)\nled.value(0)\n")
      .replace("    else:\n        led.value(0)\n", "");
    expect(wrong).not.toBe(answer);
    expect(judge(step.rules, { code: wrong }, files).pass).toBe(false);
  });
  it("디버깅: 증상 1 은 PULL_DOWN(실보드에서도 늘 0), 증상 3 은 반복 밖 led.value(0) 으로는 못 고친다", () => {
    const { step, files } = loadStep("60-pull-resistor", "debug");
    if (step.type !== "debug") throw new Error("debug 아님");
    const [s1, , s3] = step.symptoms;
    expect(s1.code).toContain("Pin(14, Pin.IN, Pin.PULL_DOWN)");
    expect(judge(s1.rules, { code: s1.code }, files).pass).toBe(false);
    expect(judge(s1.rules, { code: s1.code.replace("Pin.PULL_DOWN", "Pin.PULL_UP") }, files).pass).toBe(true);
    const fake = s3.code.replace("led = Pin(26, Pin.OUT)\n", "led = Pin(26, Pin.OUT)\nled.value(0)\n");
    expect(fake).not.toBe(s3.code);
    expect(judge(s3.rules, { code: fake }, files).pass).toBe(false);
  });
});
