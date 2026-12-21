import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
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
