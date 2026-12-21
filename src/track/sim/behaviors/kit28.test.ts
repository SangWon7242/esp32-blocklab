import { describe, expect, it } from "vitest";
import { device, run, simFor } from "../testing";

/** 28장(S25 두 가지 부저) 동작 — 실제 배선 장면(세 보드)으로 */
describe("28장 두 가지 부저", () => {
  for (const board of ["plus", "devkit", "expansion"] as const) {
    it(`${board}: 버튼을 누르는 동안 32번 수동 부저가 960 · 770 Hz 를 번갈아, 떼면 조용`, () => {
      const sim = simFor("28-two-buzzers", board);
      const btn = device(sim, "button");
      const buzzers = sim.devices.filter((d) => d.kind === "buzzer");
      expect(buzzers.map((d) => (d.kind === "buzzer" ? `${d.pin}:${d.active}` : "")).sort()).toEqual(["25:true", "32:false"]);
      run(sim, 0.5);
      expect(sim.outputs.tone[32] ?? 0).toBe(0);
      sim.inputs.pressed[btn.part] = true;
      const heard = new Set<number>();
      for (let t = 0; t < 1.5; t += 1 / 60) {
        run(sim, 1 / 60);
        heard.add(sim.outputs.tone[32] ?? 0);
      }
      expect(heard.has(960) && heard.has(770)).toBe(true);
      expect(sim.outputs.pins[25] ?? 0).toBe(0);
      sim.inputs.pressed[btn.part] = false;
      run(sim, 1);
      expect(sim.outputs.tone[32] ?? 0).toBe(0);
    });
  }
});
